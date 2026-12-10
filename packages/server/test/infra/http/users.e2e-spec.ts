import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import {
  PasswordHasher as AuthenticationPasswordHasher,
  SessionService,
} from '@nestjs/authentication';
import { InMemoryMailTransport, MailTransport } from '@nestjs/mail';
import { OutboxRelay } from '@nestjs/outbox';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import {
  sessionResponseSchema,
  type UserDTO,
  userListResponseSchema,
  userResponseSchema,
} from '@rh/contracts';
import request from 'supertest';
import { CompaniesRepository } from '../../../src/domain/companies/application/repositories/companies-repository';
import type { Company } from '../../../src/domain/companies/enterprise/entities/company';
import { UsersRepository } from '../../../src/domain/users/application/repositories/users-repository';
import { User } from '../../../src/domain/users/enterprise/entities/user';
import { AppModule } from '../../../src/infra/app.module';
import { configureApp } from '../../../src/infra/configure-app';
import { FirstAccessMail } from '../../../src/infra/mail/mails/first-access.mail';
import { makeCompany } from '../../factories/make-company';

const WEB_URL = 'http://localhost:3000';

function uniqueEmail(): string {
  return `e2e-${randomUUID()}@rh.test`;
}

let ipCounter = 0;
/** Um IP novo por requisição limitada: os testes não esbarram no rate limit. */
function freshIp(): string {
  ipCounter++;
  return `10.200.${(ipCounter >> 8) & 255}.${ipCounter & 255}`;
}

describe('Usuários (e2e)', () => {
  const mailbox = new InMemoryMailTransport();
  let app: INestApplication | undefined;
  let users: UsersRepository;
  let companies: CompaniesRepository;
  let sessions: SessionService;
  let hasher: AuthenticationPasswordHasher;
  let relay: OutboxRelay;
  let admin: User;
  let adminCookie: string;
  let userCookie: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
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
    companies = moduleRef.get(CompaniesRepository);
    sessions = moduleRef.get(SessionService);
    hasher = moduleRef.get(AuthenticationPasswordHasher);
    relay = moduleRef.get(OutboxRelay);

    admin = await givenUser({ isAdmin: true });
    adminCookie = await cookieFor(admin);
    userCookie = await cookieFor(await givenUser());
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

  async function givenCompany(
    override: Parameters<typeof makeCompany>[0] = {},
  ): Promise<Company> {
    const company = makeCompany(override);
    await companies.create(company);
    return company;
  }

  async function cookieFor(user: User): Promise<string> {
    const { cookie } = await sessions.create(user.id.toString());
    return cookie.split(';')[0];
  }

  function http() {
    return request(app!.getHttpServer());
  }

  /** O `__Host-sid=…` do Set-Cookie da resposta. */
  function sessionCookie(response: request.Response): string {
    const setCookie = [response.headers['set-cookie'] ?? []].flat();
    const cookie = setCookie.find((value) => value.startsWith('__Host-sid='));
    expect(cookie).toBeDefined();
    return cookie!.split(';')[0];
  }

  /** Requisição de admin, vinda do web. */
  function asAdmin(
    method: 'get' | 'post' | 'put' | 'patch',
    path: string,
    cookie = adminCookie,
  ) {
    return http()[method](path).set('Cookie', cookie).set('Origin', WEB_URL);
  }

  function firstAccess(token: string, password: string): request.Test {
    return http()
      .post('/auth/first-access')
      .set('X-Forwarded-For', freshIp())
      .set('Origin', WEB_URL)
      .send({ token, password });
  }

  function login(email: string, password: string): request.Test {
    return http()
      .post('/auth/login')
      .set('X-Forwarded-For', freshIp())
      .set('Origin', WEB_URL)
      .send({ email, password });
  }

  /** Entrega o outbox até chegar o e-mail de primeiro acesso, e devolve o token. */
  async function firstAccessToken(to: string, count = 1): Promise<string> {
    for (let attempt = 0; attempt < 50; attempt++) {
      await relay.runOnce();
      const mails = mailbox.filter({ to, mail: FirstAccessMail });
      if (mails.length >= count) {
        const link = mails[count - 1].link('/primeiro-acesso');
        expect(link.origin).toBe(WEB_URL);
        return link.searchParams.get('token')!;
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error(`O e-mail de primeiro acesso para ${to} não chegou.`);
  }

  async function createUser(body: Partial<Record<string, unknown>> = {}) {
    const response = await asAdmin('post', '/users')
      .send({
        name: 'Ana Souza',
        email: uniqueEmail(),
        isAdmin: false,
        companyIds: [],
        ...body,
      })
      .expect(201);
    return userResponseSchema.parse(response.body).user;
  }

  describe('acesso', () => {
    it('401 sem sessão e 403 para quem não é admin, em todas as rotas', async () => {
      const id = randomUUID();
      const body = {
        name: 'X',
        email: uniqueEmail(),
        isAdmin: false,
        companyIds: [],
      };
      const routes: ['get' | 'post' | 'put' | 'patch', string, object?][] = [
        ['get', '/users'],
        ['get', `/users/${id}`],
        ['post', '/users', body],
        ['put', `/users/${id}`, body],
        ['patch', `/users/${id}/status`, { isActive: false }],
        ['post', `/users/${id}/resend-first-access`],
      ];

      for (const [method, path, payload] of routes) {
        await http()
          [method](path)
          .set('Origin', WEB_URL)
          .send(payload)
          .expect(401);
        await asAdmin(method, path, userCookie).send(payload).expect(403);
      }
    });
  });

  describe('cadastro e primeiro acesso', () => {
    it('cadastra pendente, manda o link e o primeiro acesso ativa o usuário', async () => {
      const [beta, alfa] = [
        await givenCompany({ name: 'Beta' }),
        await givenCompany({ name: 'Alfa' }),
      ];
      const email = uniqueEmail();

      const created = await createUser({
        name: '  Ana Souza ',
        email: email.toUpperCase(),
        isAdmin: true,
        companyIds: [beta.id.toString(), alfa.id.toString()],
      });

      expect(created).toMatchObject({
        name: 'Ana Souza',
        email,
        isAdmin: true,
        status: 'pending',
        companies: [
          { id: alfa.id.toString(), name: 'Alfa', isActive: true },
          { id: beta.id.toString(), name: 'Beta', isActive: true },
        ],
      });
      // Nada de senha nem do link na resposta.
      expect(Object.keys(created).sort()).toEqual(
        [
          'companies',
          'createdAt',
          'email',
          'id',
          'isAdmin',
          'name',
          'status',
          'updatedAt',
        ].sort(),
      );

      // Pendente não entra.
      await login(email, 'qualquer-senha').expect(401);

      const token = await firstAccessToken(email);
      const mail = mailbox.find({ to: email, mail: FirstAccessMail })!;
      expect(mail.subject).toBe('Seu acesso ao RH');
      expect(mail.html).toContain('Olá, Ana Souza.');

      // Senha curta: recusada sem gastar o link.
      await firstAccess(token, 'curta').expect(400);
      const done = await firstAccess(token, 'senha-nova-123').expect(200);
      // Já entra: a resposta é a do login, e o cookie abre a sessão.
      expect(sessionResponseSchema.parse(done.body).user).toEqual({
        id: created.id,
        name: 'Ana Souza',
        email,
        isAdmin: true,
        companies: [
          { id: alfa.id.toString(), name: 'Alfa' },
          { id: beta.id.toString(), name: 'Beta' },
        ],
      });
      const cookie = sessionCookie(done);
      const me = await http().get('/auth/me').set('Cookie', cookie).expect(200);
      expect(sessionResponseSchema.parse(me.body).user.id).toBe(created.id);

      await login(email, 'senha-nova-123').expect(200);
      const after = await asAdmin('get', `/users/${created.id}`).expect(200);
      expect(userResponseSchema.parse(after.body).user.status).toBe('active');

      // O link vale uma vez só.
      const again = await firstAccess(token, 'outra-senha-123').expect(400);
      expect(again.body.message).toBe(
        'Link inválido ou expirado. Peça a um administrador que reenvie o primeiro acesso.',
      );
    });

    it('400 para token desconhecido', async () => {
      await firstAccess('token-que-nao-existe', 'senha-nova-123').expect(400);
    });

    it('409 para e-mail de outro usuário, sem diferenciar maiúsculas', async () => {
      const existing = await givenUser();

      const response = await asAdmin('post', '/users')
        .send({
          name: 'Outra',
          email: existing.email.toUpperCase(),
          isAdmin: false,
          companyIds: [],
        })
        .expect(409);
      expect(response.body.message).toContain(existing.email);
    });

    it('400 para empresa inativa ou que não existe, e para corpo fora do contrato', async () => {
      const inactive = await givenCompany({ isActive: false });

      for (const companyId of [inactive.id.toString(), randomUUID()]) {
        const response = await asAdmin('post', '/users')
          .send({
            name: 'Ana',
            email: uniqueEmail(),
            isAdmin: false,
            companyIds: [companyId],
          })
          .expect(400);
        expect(response.body.message).toBe(
          'Vincule o usuário só a empresas cadastradas e ativas.',
        );
      }

      await asAdmin('post', '/users')
        .send({ name: 'Ana', email: 'ana', isAdmin: false, companyIds: [] })
        .expect(400);
      await asAdmin('post', '/users')
        .send({ name: 'Ana', email: uniqueEmail(), companyIds: [] })
        .expect(400);
    });
  });

  describe('reenviar primeiro acesso', () => {
    it('manda um link novo e o anterior deixa de valer', async () => {
      const created = await createUser();
      const oldToken = await firstAccessToken(created.email);

      await asAdmin('post', `/users/${created.id}/resend-first-access`).expect(
        204,
      );
      const newToken = await firstAccessToken(created.email, 2);

      expect(newToken).not.toBe(oldToken);
      await firstAccess(oldToken, 'senha-nova-123').expect(400);
      await firstAccess(newToken, 'senha-nova-123').expect(200);
    });

    it('409 para quem já fez o primeiro acesso, 404 para quem não existe', async () => {
      const active = await givenUser();

      await asAdmin(
        'post',
        `/users/${active.id.toString()}/resend-first-access`,
      ).expect(409);
      await asAdmin(
        'post',
        `/users/${randomUUID()}/resend-first-access`,
      ).expect(404);
    });
  });

  describe('PUT /users/:id', () => {
    it('edita nome, e-mail, perfil e empresas', async () => {
      const [a, b] = [await givenCompany(), await givenCompany()];
      const user = await givenUser({ name: 'Bruno' });
      const email = uniqueEmail();

      const response = await asAdmin('put', `/users/${user.id.toString()}`)
        .send({
          name: 'Bruno Lima',
          email,
          isAdmin: true,
          companyIds: [a.id.toString(), b.id.toString()],
        })
        .expect(200);
      const edited = userResponseSchema.parse(response.body).user;
      expect(edited).toMatchObject({
        name: 'Bruno Lima',
        email,
        isAdmin: true,
        status: 'active',
      });
      expect(edited.companies.map((company) => company.id).sort()).toEqual(
        [a.id.toString(), b.id.toString()].sort(),
      );

      const removed = await asAdmin('put', `/users/${user.id.toString()}`)
        .send({ name: 'Bruno Lima', email, isAdmin: true, companyIds: [] })
        .expect(200);
      expect(userResponseSchema.parse(removed.body).user.companies).toEqual([]);
    });

    it('trocar o e-mail de quem está pendente manda um link novo para o endereço novo', async () => {
      const created = await createUser();
      const oldToken = await firstAccessToken(created.email);
      const email = uniqueEmail();

      await asAdmin('put', `/users/${created.id}`)
        .send({ name: created.name, email, isAdmin: false, companyIds: [] })
        .expect(200);

      const newToken = await firstAccessToken(email);
      await firstAccess(oldToken, 'senha-nova-123').expect(400);
      await firstAccess(newToken, 'senha-nova-123').expect(200);
      await login(email, 'senha-nova-123').expect(200);
    });

    it('mantém o vínculo com uma empresa desativada depois, mas recusa um vínculo novo com ela', async () => {
      const company = await givenCompany();
      const user = await givenUser();
      const body = {
        name: user.name,
        email: user.email,
        isAdmin: false,
        companyIds: [company.id.toString().toUpperCase()],
      };
      await asAdmin('put', `/users/${user.id.toString()}`)
        .send(body)
        .expect(200);
      await asAdmin('patch', `/companies/${company.id.toString()}/status`)
        .send({ isActive: false })
        .expect(200);

      const kept = await asAdmin('put', `/users/${user.id.toString()}`)
        .send({ ...body, name: 'Outro nome' })
        .expect(200);
      expect(userResponseSchema.parse(kept.body).user.companies).toEqual([
        { id: company.id.toString(), name: company.name, isActive: false },
      ]);

      const other = await givenUser();
      await asAdmin('put', `/users/${other.id.toString()}`)
        .send({ ...body, email: other.email })
        .expect(400);
    });

    it('o admin não tira o próprio perfil de administrador (nem com o id em maiúsculas)', async () => {
      for (const id of [
        admin.id.toString(),
        admin.id.toString().toUpperCase(),
      ]) {
        const response = await asAdmin('put', `/users/${id}`)
          .send({
            name: admin.name,
            email: admin.email,
            isAdmin: false,
            companyIds: [],
          })
          .expect(403);
        expect(response.body.message).toBe(
          'Você não pode remover o seu próprio perfil de administrador.',
        );
      }
    });

    it('409 para e-mail de outro usuário, 404 para quem não existe', async () => {
      const [first, second] = [await givenUser(), await givenUser()];
      const body = {
        name: 'X',
        email: first.email,
        isAdmin: false,
        companyIds: [],
      };

      await asAdmin('put', `/users/${second.id.toString()}`)
        .send(body)
        .expect(409);
      await asAdmin('put', `/users/${randomUUID()}`)
        .send({ ...body, email: uniqueEmail() })
        .expect(404);
    });
  });

  describe('PATCH /users/:id/status', () => {
    it('desativa (encerra as sessões e bloqueia o login) e ativa de novo', async () => {
      const user = await givenUser({}, 'senha-certa-123');
      const cookie = await cookieFor(user);
      await http().get('/auth/me').set('Cookie', cookie).expect(200);

      const off = await asAdmin('patch', `/users/${user.id.toString()}/status`)
        .send({ isActive: false })
        .expect(200);
      expect(userResponseSchema.parse(off.body).user.status).toBe('inactive');
      expect(await sessions.list(user.id.toString())).toEqual([]);
      await http().get('/auth/me').set('Cookie', cookie).expect(401);
      await login(user.email, 'senha-certa-123').expect(401);

      const on = await asAdmin('patch', `/users/${user.id.toString()}/status`)
        .send({ isActive: true })
        .expect(200);
      expect(userResponseSchema.parse(on.body).user.status).toBe('active');
      await login(user.email, 'senha-certa-123').expect(200);
    });

    it('o admin não desativa a si mesmo', async () => {
      await asAdmin('patch', `/users/${admin.id.toString()}/status`)
        .send({ isActive: false })
        .expect(403);
      await http().get('/auth/me').set('Cookie', adminCookie).expect(200);
    });

    it('400 para isActive que não é boolean', async () => {
      const user = await givenUser();

      await asAdmin('patch', `/users/${user.id.toString()}/status`)
        .send({ isActive: 'false' })
        .expect(400);
    });
  });

  describe('GET /users', () => {
    it('pagina e filtra por nome ou e-mail, status e empresa, em ordem de nome', async () => {
      const tag = randomUUID().slice(0, 8);
      const company = await givenCompany();
      const carla = await givenUser({ name: `Carla ${tag}` });
      await asAdmin('put', `/users/${carla.id.toString()}`)
        .send({
          name: carla.name,
          email: carla.email,
          isAdmin: false,
          companyIds: [company.id.toString()],
        })
        .expect(200);
      await givenUser({ name: `Ana ${tag}` });
      await givenUser({ name: `Bruno ${tag}`, status: 'INACTIVE' });

      const list = async (query: Record<string, string>) => {
        const response = await asAdmin('get', '/users')
          .query(query)
          .expect(200);
        return userListResponseSchema.parse(response.body);
      };
      const names = (users: UserDTO[]) => users.map((user) => user.name);

      expect(names((await list({ search: tag })).users)).toEqual([
        `Ana ${tag}`,
        `Bruno ${tag}`,
        `Carla ${tag}`,
      ]);
      expect(
        await list({ search: tag, page: '2', perPage: '2' }),
      ).toMatchObject({ total: 3, page: 2, perPage: 2 });
      expect(
        names((await list({ search: tag, status: 'inactive' })).users),
      ).toEqual([`Bruno ${tag}`]);
      expect(
        names(
          (await list({ companyId: company.id.toString().toUpperCase() }))
            .users,
        ),
      ).toEqual([`Carla ${tag}`]);
      expect(
        (await list({ search: carla.email.toUpperCase() })).users[0].companies,
      ).toEqual([
        { id: company.id.toString(), name: company.name, isActive: true },
      ]);
    });

    it('filtra os pendentes', async () => {
      const created = await createUser({ name: `Pendente ${randomUUID()}` });

      const response = await asAdmin('get', '/users')
        .query({ search: created.email, status: 'pending' })
        .expect(200);

      expect(
        userListResponseSchema.parse(response.body).users.map((u) => u.id),
      ).toEqual([created.id]);
    });

    it('400 para query fora do contrato', async () => {
      await asAdmin('get', '/users').query({ status: 'todos' }).expect(400);
      await asAdmin('get', '/users').query({ companyId: 'x' }).expect(400);
      await asAdmin('get', '/users').query({ perPage: '101' }).expect(400);
    });
  });

  it('GET /users/:id devolve 404 para quem não existe', async () => {
    await asAdmin('get', `/users/${randomUUID()}`).expect(404);
    await asAdmin('get', '/users/nao-e-uuid').expect(404);
  });
});
