import { randomBytes, randomUUID } from 'node:crypto';
import {
  Controller,
  Get,
  type INestApplication,
  Module,
  Post,
} from '@nestjs/common';
import {
  PasswordHasher as AuthenticationPasswordHasher,
  SessionService,
} from '@nestjs/authentication';
import { authenticationStoreContract } from '@nestjs/authentication/testing';
import { InMemoryMailTransport, MailTransport } from '@nestjs/mail';
import { OutboxRelay } from '@nestjs/outbox';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { sessionResponseSchema } from '@rh/contracts';
import request from 'supertest';
import { UsersRepository } from '../../../src/domain/users/application/repositories/users-repository';
import { CreateInitialAdminService } from '../../../src/domain/users/application/services/create-initial-admin.service';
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

// Rotas só de teste, para o que as rotas de /auth não cobrem: o guard de
// admin e um POST qualquer com sessão (CSRF).
// Registrado no ProtectedModule, logo abaixo (a regra só olha `src/`).
// eslint-disable-next-line @darraghor/nestjs-typed/injectable-should-be-provided
@Controller('tests/auth')
class ProtectedController {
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
const INVALID_CREDENTIALS = 'E-mail ou senha inválidos.';

function uniqueEmail(): string {
  return `e2e-${randomUUID()}@rh.test`;
}

let ipCounter = 0;

/**
 * Um IP novo para o rate limiting (`X-Forwarded-For`, com `trust proxy`):
 * cada teste conta as próprias tentativas, sem esbarrar no limite dos outros.
 */
function freshIp(): string {
  ipCounter++;
  return `10.${(ipCounter >> 16) & 255}.${(ipCounter >> 8) & 255}.${ipCounter & 255}`;
}

/** O par `nome=valor` do cookie de sessão gravado pela resposta. */
function sessionCookieFrom(response: request.Response): string | undefined {
  const setCookie = ([] as string[]).concat(
    response.headers['set-cookie'] ?? [],
  );
  return setCookie
    .find((cookie) => cookie.startsWith('__Host-sid='))
    ?.split(';')[0];
}

describe('Autenticação (e2e)', () => {
  const mailbox = new InMemoryMailTransport();
  let app: INestApplication | undefined;
  let users: UsersRepository;
  let sessions: SessionService;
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

  /** Uma sessão aberta direto no `SessionService`, sem passar pelo login. */
  async function sessionCookie(user: User): Promise<string> {
    const { cookie } = await sessions.create(user.id.toString());
    return cookie.split(';')[0];
  }

  function http() {
    return request(app!.getHttpServer());
  }

  function login(
    body: { email: string; password: string },
    ip = freshIp(),
  ): request.Test {
    return http()
      .post('/auth/login')
      .set('X-Forwarded-For', ip)
      .set('Origin', WEB_URL)
      .send(body);
  }

  /** Loga pelo POST /auth/login e devolve o cookie de sessão gravado. */
  async function loginCookie(email: string, password: string): Promise<string> {
    const response = await login({ email, password }).expect(200);
    const cookie = sessionCookieFrom(response);
    expect(cookie).toBeDefined();
    return cookie!;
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

  describe('POST /auth/login', () => {
    it('grava o cookie de sessão e devolve o usuário', async () => {
      const user = await givenUser({ name: 'Maria' }, 'senha-certa-123');

      const response = await login({
        // O e-mail vale em qualquer caixa.
        email: user.email.toUpperCase(),
        password: 'senha-certa-123',
      }).expect(200);

      expect(sessionResponseSchema.parse(response.body)).toEqual({
        user: {
          id: user.id.toString(),
          name: 'Maria',
          email: user.email,
          isAdmin: false,
          companies: [],
        },
      });
      const setCookie = ([] as string[]).concat(response.headers['set-cookie']);
      const cookie = setCookie.find((c) => c.startsWith('__Host-sid='));
      expect(cookie).toMatch(/HttpOnly/i);
      expect(cookie).toMatch(/Secure/i);
      expect(cookie).toMatch(/SameSite=Lax/i);
      expect(cookie).toMatch(/Path=\//i);
    });

    it('responde 401 com a mesma mensagem para senha errada, e-mail sem conta e usuário inativo', async () => {
      const user = await givenUser({}, 'senha-certa-123');
      const inactive = await givenUser(
        { status: 'INACTIVE' },
        'senha-certa-123',
      );

      for (const body of [
        { email: user.email, password: 'senha-errada' },
        { email: uniqueEmail(), password: 'senha-certa-123' },
        { email: inactive.email, password: 'senha-certa-123' },
      ]) {
        const response = await login(body).expect(401);
        expect(response.body.message).toBe(INVALID_CREDENTIALS);
        expect(sessionCookieFrom(response)).toBeUndefined();
      }
    });

    it('responde 400 para um corpo fora do contrato', async () => {
      await login({ email: 'maria', password: 'x' }).expect(400);
      await login({ email: uniqueEmail(), password: '' }).expect(400);
    });

    it('recusa um login vindo de outra origem (403)', async () => {
      const user = await givenUser({}, 'senha-certa-123');

      await http()
        .post('/auth/login')
        .set('X-Forwarded-For', freshIp())
        .set('Origin', 'https://site-malicioso.test')
        .set('Sec-Fetch-Site', 'cross-site')
        .send({ email: user.email, password: 'senha-certa-123' })
        .expect(403);
    });

    it('apaga a sessão que o navegador tinha antes (session fixation)', async () => {
      const user = await givenUser({}, 'senha-certa-123');
      const before = await sessionCookie(user);

      const response = await login({
        email: user.email,
        password: 'senha-certa-123',
      })
        .set('Cookie', before)
        .expect(200);

      const after = sessionCookieFrom(response)!;
      expect(after).not.toBe(before);
      await http().get('/auth/me').set('Cookie', before).expect(401);
      await http().get('/auth/me').set('Cookie', after).expect(200);
    });

    it('limita as tentativas por IP (429), sem afetar outro IP', async () => {
      const ip = freshIp();
      const body = { email: uniqueEmail(), password: 'senha-errada' };

      for (let attempt = 0; attempt < 10; attempt++) {
        await login(body, ip).expect(401);
      }
      const blocked = await login(body, ip).expect(429);
      expect(blocked.body.message).toBe(
        'Muitas tentativas. Aguarde um pouco e tente de novo.',
      );

      await login(body, freshIp()).expect(401);
    });
  });

  describe('sessão por cookie', () => {
    it('/health não exige sessão', async () => {
      await http().get('/health').expect(200);
    });

    it('GET /auth/me: 401 sem sessão, o usuário com a sessão do login', async () => {
      const user = await givenUser({ isAdmin: true }, 'senha-certa-123');
      await http().get('/auth/me').expect(401);

      const cookie = await loginCookie(user.email, 'senha-certa-123');
      const response = await http()
        .get('/auth/me')
        .set('Cookie', cookie)
        .expect(200);

      expect(sessionResponseSchema.parse(response.body).user).toEqual({
        id: user.id.toString(),
        name: user.name,
        email: user.email,
        isAdmin: true,
        companies: [],
      });
    });

    it('um usuário inativado perde o acesso na hora', async () => {
      const user = await givenUser();
      const cookie = await sessionCookie(user);
      await prisma.user.update({
        where: { id: user.id.toString() },
        data: { status: 'INACTIVE' },
      });

      await http().get('/auth/me').set('Cookie', cookie).expect(401);
    });

    it('uma sessão com id de usuário que não é UUID é encerrada (401, não 500)', async () => {
      const { cookie } = await sessions.create('nao-e-um-uuid');

      await http()
        .get('/auth/me')
        .set('Cookie', cookie.split(';')[0])
        .expect(401);
    });

    it('rota de admin: 401 sem sessão, 403 para quem não é admin, 200 para o admin', async () => {
      const user = await givenUser();
      const admin = await givenUser({ isAdmin: true });

      await http().get('/tests/auth/admin').expect(401);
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
        .options('/auth/me')
        .set('Origin', WEB_URL)
        .set('Access-Control-Request-Method', 'GET');
      expect(fromWeb.headers['access-control-allow-origin']).toBe(WEB_URL);
      expect(fromWeb.headers['access-control-allow-credentials']).toBe('true');

      // A resposta sempre libera só o web, nunca ecoa a origem de quem pediu:
      // o navegador do outro site bloqueia a leitura.
      const fromElsewhere = await http()
        .options('/auth/me')
        .set('Origin', 'https://site-malicioso.test')
        .set('Access-Control-Request-Method', 'GET');
      expect(fromElsewhere.headers['access-control-allow-origin']).toBe(
        WEB_URL,
      );
    });
  });

  describe('POST /auth/logout', () => {
    it('encerra a sessão e apaga o cookie', async () => {
      const user = await givenUser({}, 'senha-certa-123');
      const cookie = await loginCookie(user.email, 'senha-certa-123');

      const response = await http()
        .post('/auth/logout')
        .set('Origin', WEB_URL)
        .set('Cookie', cookie)
        .expect(204);

      const cleared = ([] as string[])
        .concat(response.headers['set-cookie'] ?? [])
        .find((c) => c.startsWith('__Host-sid='));
      expect(cleared).toMatch(/Max-Age=0|Expires=Thu, 01 Jan 1970/i);
      await http().get('/auth/me').set('Cookie', cookie).expect(401);
    });

    it('responde 204 mesmo sem sessão', async () => {
      await http().post('/auth/logout').set('Origin', WEB_URL).expect(204);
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

    function forgotPassword(email: string, ip = freshIp()): request.Test {
      return http()
        .post('/auth/forgot-password')
        .set('X-Forwarded-For', ip)
        .set('Origin', WEB_URL)
        .send({ email });
    }

    function resetPassword(token: string, password: string): request.Test {
      return http()
        .post('/auth/reset-password')
        .set('X-Forwarded-For', freshIp())
        .set('Origin', WEB_URL)
        .send({ token, password });
    }

    /** Pede o link por HTTP e devolve o token do e-mail. */
    async function requestResetToken(email: string): Promise<string> {
      await forgotPassword(email).expect(202);
      const mail = await waitForResetMail(email);
      return mail.link('/redefinir-senha').searchParams.get('token')!;
    }

    it('envia o link pelo outbox, troca a senha e derruba as sessões', async () => {
      const user = await givenUser({ name: 'Maria' }, 'senha-antiga-123');
      const oldSession = await loginCookie(user.email, 'senha-antiga-123');

      const response = await forgotPassword(user.email).expect(202);
      expect(response.text).toBe('');
      const mail = await waitForResetMail(user.email);

      expect(mail.subject).toBe('Redefinição de senha do RH');
      expect(mail.html).toContain('Olá, Maria.');
      const link = mail.link('/redefinir-senha');
      expect(link.origin).toBe(WEB_URL);
      const token = link.searchParams.get('token')!;

      await resetPassword(token, 'senha-nova-456').expect(204);

      // A sessão aberta com a senha antiga caiu.
      await http().get('/auth/me').set('Cookie', oldSession).expect(401);
      await login({ email: user.email, password: 'senha-antiga-123' }).expect(
        401,
      );
      await login({ email: user.email, password: 'senha-nova-456' }).expect(
        200,
      );
      // O link só funciona uma vez.
      const reused = await resetPassword(token, 'outra-senha-789').expect(400);
      expect(reused.body.message).toMatch(/Link inválido ou expirado/);
    });

    it('responde igual (202, sem corpo) para um e-mail sem conta, e não envia nada', async () => {
      const email = uniqueEmail();

      const response = await forgotPassword(email).expect(202);

      expect(response.text).toBe('');
      await settle();
      mailbox.assertNotSent({ to: email });
    });

    it('não envia nada para um usuário inativo', async () => {
      const user = await givenUser({ status: 'INACTIVE' });

      await forgotPassword(user.email).expect(202);
      await settle();

      mailbox.assertNotSent({ to: user.email });
      expect(
        await prisma.emailToken.count({
          where: { userId: user.id.toString() },
        }),
      ).toBe(0);
    });

    it('recusa uma senha nova curta (400) sem gastar o link', async () => {
      const user = await givenUser();
      const token = await requestResetToken(user.email);

      await resetPassword(token, 'curta').expect(400);
      await resetPassword(token, 'senha-nova-456').expect(204);
    });

    it('recusa um token desconhecido (400)', async () => {
      await resetPassword('token-que-nao-existe', 'senha-nova-456').expect(400);
    });

    it('limita os pedidos por IP (429)', async () => {
      const ip = freshIp();

      for (let attempt = 0; attempt < 5; attempt++) {
        await forgotPassword(uniqueEmail(), ip).expect(202);
      }
      await forgotPassword(uniqueEmail(), ip).expect(429);
      await settle();
    });

    it('limita os pedidos por e-mail (429), mesmo vindo de IPs diferentes', async () => {
      const email = uniqueEmail();

      for (let attempt = 0; attempt < 3; attempt++) {
        await forgotPassword(email).expect(202);
      }
      // Em outra caixa: o limite vale para o endereço, não para o texto.
      await forgotPassword(email.toUpperCase()).expect(429);
      await forgotPassword(uniqueEmail()).expect(202);
      await settle();
    });

    it('limita as tentativas de reset por IP (429)', async () => {
      const ip = freshIp();
      const attempt = () =>
        http()
          .post('/auth/reset-password')
          .set('X-Forwarded-For', ip)
          .set('Origin', WEB_URL)
          .send({ token: 'token-que-nao-existe', password: 'senha-nova-456' });

      for (let i = 0; i < 10; i++) {
        await attempt().expect(400);
      }
      await attempt().expect(429);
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
