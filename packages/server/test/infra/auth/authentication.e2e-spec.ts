import { randomBytes, randomUUID } from 'node:crypto';
import {
  Controller,
  Get,
  type INestApplication,
  Module,
  Post,
} from '@nestjs/common';
import {
  CurrentUser,
  PasswordHasher as AuthenticationPasswordHasher,
  PasswordResetService,
  SessionService,
} from '@nestjs/authentication';
import { authenticationStoreContract } from '@nestjs/authentication/testing';
import { InMemoryMailTransport, MailTransport } from '@nestjs/mail';
import { OutboxRelay } from '@nestjs/outbox';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { UsersRepository } from '../../../src/domain/users/application/repositories/users-repository';
import { AuthenticateUserService } from '../../../src/domain/users/application/services/authenticate-user.service';
import { CreateInitialAdminService } from '../../../src/domain/users/application/services/create-initial-admin.service';
import { InvalidCredentialsError } from '../../../src/domain/users/application/services/errors/invalid-credentials-error';
import { User } from '../../../src/domain/users/enterprise/entities/user';
import { AppModule } from '../../../src/infra/app.module';
import { AdminOnly } from '../../../src/infra/auth/admin.guard';
import {
  MAX_PENDING_EMAIL_TOKENS_PER_USER,
  PrismaAuthenticationStore,
} from '../../../src/infra/auth/prisma-authentication.store';
import { configureApp } from '../../../src/infra/configure-app';
import { PrismaService } from '../../../src/infra/database/prisma/prisma.service';
import { PasswordResetMail } from '../../../src/infra/mail/mails/password-reset.mail';

// Rotas só de teste: os controllers de login, logout e reset entram quando
// os contratos da API (#11) existirem. Até lá, o login é o
// `AuthenticateUserService` + `SessionService.create()`.
// Registrado no ProtectedModule, logo abaixo (a regra só olha `src/`).
// eslint-disable-next-line @darraghor/nestjs-typed/injectable-should-be-provided
@Controller('tests/auth')
class ProtectedController {
  @Get('me')
  me(@CurrentUser() user: User) {
    return { email: user.email };
  }

  @AdminOnly()
  @Get('admin')
  admin() {
    return { ok: true };
  }

  @Post('echo')
  echo() {
    return { ok: true };
  }
}

@Module({ controllers: [ProtectedController] })
class ProtectedModule {}

const WEB_URL = 'http://localhost:3000';

function uniqueEmail(): string {
  return `e2e-${randomUUID()}@rh.test`;
}

describe('Autenticação (e2e)', () => {
  const mailbox = new InMemoryMailTransport();
  let app: INestApplication | undefined;
  let users: UsersRepository;
  let sessions: SessionService;
  let passwordReset: PasswordResetService;
  let hasher: AuthenticationPasswordHasher;
  let relay: OutboxRelay;
  let store: PrismaAuthenticationStore;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule, ProtectedModule],
    })
      .overrideProvider(MailTransport)
      .useValue(mailbox)
      // O custo padrão do scrypt (128 MiB por hash) só deixaria o teste lento.
      .overrideProvider(AuthenticationPasswordHasher)
      .useValue(new AuthenticationPasswordHasher({ logN: 10 }))
      .compile();

    const nestApp = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(nestApp);
    await nestApp.init();
    app = nestApp;

    users = moduleRef.get(UsersRepository);
    sessions = moduleRef.get(SessionService);
    passwordReset = moduleRef.get(PasswordResetService);
    hasher = moduleRef.get(AuthenticationPasswordHasher);
    relay = moduleRef.get(OutboxRelay);
    store = moduleRef.get(PrismaAuthenticationStore);
    prisma = moduleRef.get(PrismaService);
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(() => {
    mailbox.clear();
  });

  async function givenUser(
    overrides: Partial<Parameters<typeof User.create>[0]> = {},
    password = 'senha-atual-123',
  ): Promise<User> {
    const user = User.create({
      name: 'Maria',
      email: uniqueEmail(),
      passwordHash: await hasher.hash(password),
      ...overrides,
    });
    await users.create(user);
    return user;
  }

  /** O cookie de uma sessão nova do usuário, como o login vai gravar. */
  async function sessionCookie(user: User): Promise<string> {
    const { cookie } = await sessions.create(user.id.toString());
    return cookie.split(';')[0];
  }

  function http() {
    return request(app!.getHttpServer());
  }

  describe('stores no PostgreSQL (contrato do @nestjs/authentication)', () => {
    for (const contractCase of authenticationStoreContract(
      () => ({ sessions: store, emailTokens: store }),
      { contracts: ['sessions', 'emailTokens'], concurrent: true },
    )) {
      it(contractCase.name, () => contractCase.run());
    }

    it(`guarda no máximo ${MAX_PENDING_EMAIL_TOKENS_PER_USER} links pendentes por usuário, tirando os que expiram primeiro`, async () => {
      const userId = randomUUID();
      const now = Date.now();
      const total = MAX_PENDING_EMAIL_TOKENS_PER_USER + 2;

      for (let i = 0; i < total; i++) {
        await store.saveEmailToken({
          id: randomBytes(16).toString('hex'),
          purpose: 'password-reset',
          userId,
          email: 'maria@rh.test',
          createdAt: new Date(now),
          // O token i expira em i + 1 minutos.
          expiresAt: new Date(now + (i + 1) * 60_000),
        });
      }

      const left = await prisma.emailToken.findMany({
        where: { userId },
        orderBy: { expiresAt: 'asc' },
      });
      expect(left).toHaveLength(MAX_PENDING_EMAIL_TOKENS_PER_USER);
      expect(left[0].expiresAt).toEqual(new Date(now + 3 * 60_000));
    });
  });

  describe('sessão por cookie', () => {
    it('/health não exige sessão', async () => {
      await http().get('/health').expect(200);
    });

    it('sem sessão, uma rota protegida responde 401', async () => {
      await http().get('/tests/auth/me').expect(401);
    });

    it('com a sessão no cookie, a rota recebe o usuário', async () => {
      const user = await givenUser();

      const response = await http()
        .get('/tests/auth/me')
        .set('Cookie', await sessionCookie(user))
        .expect(200);

      expect(response.body).toEqual({ email: user.email });
    });

    it('um usuário inativado perde o acesso na hora', async () => {
      const user = await givenUser();
      const cookie = await sessionCookie(user);
      await prisma.user.update({
        where: { id: user.id.toString() },
        data: { isActive: false },
      });

      await http().get('/tests/auth/me').set('Cookie', cookie).expect(401);
    });

    it('uma sessão com id de usuário que não é UUID é encerrada (401, não 500)', async () => {
      const { cookie } = await sessions.create('nao-e-um-uuid');

      await http()
        .get('/tests/auth/me')
        .set('Cookie', cookie.split(';')[0])
        .expect(401);
    });

    it('rota de admin: 403 para quem não é admin, 200 para o admin', async () => {
      const user = await givenUser();
      const admin = await givenUser({ isAdmin: true });

      await http()
        .get('/tests/auth/admin')
        .set('Cookie', await sessionCookie(user))
        .expect(403);
      await http()
        .get('/tests/auth/admin')
        .set('Cookie', await sessionCookie(admin))
        .expect(200);
    });

    it('recusa POST de outra origem (CSRF) e aceita do web', async () => {
      const cookie = await sessionCookie(await givenUser());

      await http()
        .post('/tests/auth/echo')
        .set('Cookie', cookie)
        .set('Origin', 'https://site-malicioso.test')
        .set('Sec-Fetch-Site', 'cross-site')
        .expect(403);
      await http()
        .post('/tests/auth/echo')
        .set('Cookie', cookie)
        .set('Origin', WEB_URL)
        .expect(201);
    });

    it('libera CORS com cookies só para o web', async () => {
      const fromWeb = await http()
        .options('/tests/auth/me')
        .set('Origin', WEB_URL)
        .set('Access-Control-Request-Method', 'GET');
      expect(fromWeb.headers['access-control-allow-origin']).toBe(WEB_URL);
      expect(fromWeb.headers['access-control-allow-credentials']).toBe('true');

      // A resposta sempre libera só o web, nunca ecoa a origem de quem pediu:
      // o navegador do outro site bloqueia a leitura.
      const fromElsewhere = await http()
        .options('/tests/auth/me')
        .set('Origin', 'https://site-malicioso.test')
        .set('Access-Control-Request-Method', 'GET');
      expect(fromElsewhere.headers['access-control-allow-origin']).toBe(
        WEB_URL,
      );
    });
  });

  describe('login (AuthenticateUserService)', () => {
    it('confere a senha com o hash scrypt gravado', async () => {
      const user = await givenUser({}, 'senha-certa-123');
      const authenticate = app!.get(AuthenticateUserService);

      const ok = await authenticate.execute({
        email: user.email.toUpperCase(),
        password: 'senha-certa-123',
      });
      const wrong = await authenticate.execute({
        email: user.email,
        password: 'senha-errada',
      });

      expect(ok.isRight()).toBe(true);
      expect(wrong.value).toBeInstanceOf(InvalidCredentialsError);
    });
  });

  describe('esqueci minha senha', () => {
    /** Entrega as mensagens do outbox até o e-mail chegar (o pedido roda em segundo plano). */
    async function waitForResetMail(to: string) {
      for (let attempt = 0; attempt < 50; attempt++) {
        await relay.runOnce();
        const mail = mailbox.find({ to, mail: PasswordResetMail });
        if (mail) return mail;
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      throw new Error(`O e-mail de reset para ${to} não chegou.`);
    }

    /** Espera o pedido terminar sem e-mail: nenhuma mensagem nem link gravados. */
    async function settle(): Promise<void> {
      await new Promise((resolve) => setTimeout(resolve, 300));
      await relay.runOnce();
    }

    it('envia o link pelo outbox, troca a senha e derruba as sessões', async () => {
      const user = await givenUser({ name: 'Maria' }, 'senha-antiga-123');
      const oldSession = await sessionCookie(user);

      passwordReset.request(user.email);
      const mail = await waitForResetMail(user.email);

      expect(mail.subject).toBe('Redefinição de senha do RH');
      expect(mail.html).toContain('Olá, Maria.');
      const link = mail.link('/redefinir-senha');
      expect(link.origin).toBe(WEB_URL);
      const token = link.searchParams.get('token')!;

      const result = await passwordReset.reset(token, 'senha-nova-456');

      expect(result?.userId).toBe(user.id.toString());
      const authenticate = app!.get(AuthenticateUserService);
      expect(
        (
          await authenticate.execute({
            email: user.email,
            password: 'senha-nova-456',
          })
        ).isRight(),
      ).toBe(true);
      expect(
        (
          await authenticate.execute({
            email: user.email,
            password: 'senha-antiga-123',
          })
        ).isLeft(),
      ).toBe(true);
      // A sessão aberta com a senha antiga caiu.
      await http().get('/tests/auth/me').set('Cookie', oldSession).expect(401);
      // O link só funciona uma vez.
      expect(await passwordReset.reset(token, 'outra-senha-789')).toBeNull();
    });

    it('não envia nada para um e-mail sem conta', async () => {
      const email = uniqueEmail();

      passwordReset.request(email);
      await settle();

      mailbox.assertNotSent({ to: email });
    });

    it('não envia nada para um usuário inativo', async () => {
      const user = await givenUser({ isActive: false });

      passwordReset.request(user.email);
      await settle();

      mailbox.assertNotSent({ to: user.email });
      expect(
        await prisma.emailToken.count({
          where: { userId: user.id.toString() },
        }),
      ).toBe(0);
    });
  });

  describe('seed do administrador', () => {
    it('cria o admin uma vez e pode rodar de novo sem duplicar', async () => {
      const seed = app!.get(CreateInitialAdminService);
      const email = uniqueEmail();

      const first = await seed.execute({
        name: 'Administrador',
        email,
        password: 'senha-do-admin',
      });
      const second = await seed.execute({
        name: 'Outro nome',
        email,
        password: 'outra-senha',
      });

      expect(first.isRight() && first.value.created).toBe(true);
      expect(second.isRight()).toBe(true);
      expect(second.isRight() && second.value.created).toBe(false);
      expect(await prisma.user.count({ where: { email } })).toBe(1);
      const admin = await users.findByEmail(email);
      expect(admin).toMatchObject({ name: 'Administrador', isAdmin: true });
      expect(await hasher.verify('senha-do-admin', admin!.passwordHash)).toBe(
        true,
      );
    });
  });
});
