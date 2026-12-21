import { randomUUID } from 'node:crypto';
import {
  Controller,
  Get,
  type INestApplication,
  Module,
  NotFoundException,
  Param,
} from '@nestjs/common';
import {
  PasswordHasher as AuthenticationPasswordHasher,
  SessionService,
} from '@nestjs/authentication';
import { InMemoryMailTransport, MailTransport } from '@nestjs/mail';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import {
  ACTIVE_COMPANY_CHANGED,
  ACTIVE_COMPANY_HEADER,
  ACTIVE_COMPANY_UNAVAILABLE,
  myCompaniesResponseSchema,
} from '@rh/contracts';
import request from 'supertest';
import { UniqueEntityID } from '../../../src/core/entities/unique-entity-id';
import { CompaniesRepository } from '../../../src/domain/companies/application/repositories/companies-repository';
import type { Company } from '../../../src/domain/companies/enterprise/entities/company';
import { UsersRepository } from '../../../src/domain/users/application/repositories/users-repository';
import { User } from '../../../src/domain/users/enterprise/entities/user';
import { UserCompanyList } from '../../../src/domain/users/enterprise/entities/user-company-list';
import { AppModule } from '../../../src/infra/app.module';
import { configureApp } from '../../../src/infra/configure-app';
import { ACTIVE_COMPANY_COOKIE } from '../../../src/infra/http/company-scope/active-company-cookie';
import {
  ActiveCompany,
  CompanyScoped,
} from '../../../src/infra/http/company-scope/company-scope.guard';
import { CompanyScopeModule } from '../../../src/infra/http/company-scope/company-scope.module';
import { makeCompany } from '../../factories/make-company';

const WEB_URL = 'http://localhost:3000';
const PASSWORD = 'senha-atual-123';

// Ainda não há rotas do RH: uma rota de teste com o escopo, sobre registros
// de várias empresas, mostra a convenção (filtrar pela empresa ativa e
// responder 404 para registro de outra empresa).
interface TestRecord {
  id: string;
  companyId: string;
}
const records: TestRecord[] = [];

// Registrado no `ScopedTestModule` abaixo; a regra só procura módulos em src.
// eslint-disable-next-line @darraghor/nestjs-typed/injectable-should-be-provided
@Controller('/test-scope/records')
@CompanyScoped()
class ScopedRecordsController {
  @Get()
  list(@ActiveCompany() companyId: string) {
    return {
      companyId,
      records: records.filter((record) => record.companyId === companyId),
    };
  }

  @Get(':id')
  get(@ActiveCompany() companyId: string, @Param('id') id: string) {
    const record = records.find(
      (item) => item.id === id && item.companyId === companyId,
    );
    if (!record) throw new NotFoundException('Registro não encontrado.');
    return record;
  }
}

@Module({
  imports: [CompanyScopeModule],
  controllers: [ScopedRecordsController],
})
class ScopedTestModule {}

let ipCounter = 0;
/** Um IP novo por login: os testes não esbarram no rate limit. */
function freshIp(): string {
  ipCounter++;
  return `10.201.${(ipCounter >> 8) & 255}.${ipCounter & 255}`;
}

describe('Empresa ativa e escopo por empresa (e2e)', () => {
  let app: INestApplication | undefined;
  let users: UsersRepository;
  let companies: CompaniesRepository;
  let sessions: SessionService;
  let hasher: AuthenticationPasswordHasher;
  let alfa: Company;
  let bravo: Company;
  let inativa: Company;
  let alheia: Company;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule, ScopedTestModule],
    })
      .overrideProvider(MailTransport)
      .useValue(new InMemoryMailTransport())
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

    // Nomes com um sufixo próprio: o banco de teste é compartilhado.
    const suffix = randomUUID().slice(0, 8);
    alfa = await givenCompany({ name: `Alfa ${suffix}` });
    bravo = await givenCompany({ name: `Bravo ${suffix}` });
    inativa = await givenCompany({
      name: `Aaa Inativa ${suffix}`,
      isActive: false,
    });
    alheia = await givenCompany({ name: `Alheia ${suffix}` });
    records.push(
      { id: randomUUID(), companyId: alfa.id.toString() },
      { id: randomUUID(), companyId: alfa.id.toString() },
      { id: randomUUID(), companyId: bravo.id.toString() },
      { id: randomUUID(), companyId: alheia.id.toString() },
    );
  });

  afterAll(async () => {
    await app?.close();
  });

  async function givenCompany(
    override: Parameters<typeof makeCompany>[0],
  ): Promise<Company> {
    const company = makeCompany(override);
    await companies.create(company);
    return company;
  }

  async function givenUser(
    linked: Company[],
    overrides: Partial<Parameters<typeof User.create>[0]> = {},
  ): Promise<User> {
    const user = User.create({
      name: 'Maria',
      email: `e2e-${randomUUID()}@rh.test`,
      passwordHash: await hasher.hash(PASSWORD),
      companies: new UserCompanyList(linked.map((company) => company.id)),
      ...overrides,
    });
    await users.create(user);
    return user;
  }

  function http() {
    return request(app!.getHttpServer());
  }

  function login(user: User): request.Test {
    return http()
      .post('/auth/login')
      .set('X-Forwarded-For', freshIp())
      .set('Origin', WEB_URL)
      .send({ email: user.email, password: PASSWORD });
  }

  /** O valor de um cookie no Set-Cookie da resposta (vazio: apagado). */
  function setCookie(
    response: request.Response,
    name: string,
  ): { value: string; header: string } | undefined {
    const headers = [response.headers['set-cookie'] ?? []].flat();
    const header = headers.find((value) => value.startsWith(`${name}=`));
    if (!header) return undefined;
    return { value: header.split(';')[0].slice(name.length + 1), header };
  }

  /** Sessão aberta direto no store (sem passar pelo login). */
  async function sessionFor(user: User): Promise<string> {
    const { cookie } = await sessions.create(user.id.toString());
    return cookie.split(';')[0];
  }

  function withCompany(session: string, companyId?: string): string {
    return companyId
      ? `${session}; ${ACTIVE_COMPANY_COOKIE}=${companyId}`
      : session;
  }

  describe('login', () => {
    it('começa pela última empresa usada', async () => {
      const user = await givenUser([alfa, bravo], { lastCompanyId: bravo.id });

      const response = await login(user).expect(200);

      const cookie = setCookie(response, ACTIVE_COMPANY_COOKIE);
      expect(cookie?.value).toBe(bravo.id.toString());
      expect(cookie?.header).toMatch(/HttpOnly/i);
      expect(cookie?.header).toMatch(/Secure/i);
      expect(cookie?.header).toMatch(/SameSite=Lax/i);
      expect(cookie?.header).toMatch(/Path=\//i);
    });

    it('última usada desativada: a primeira ativa vinculada, em ordem de nome', async () => {
      const user = await givenUser([bravo, alfa, inativa], {
        lastCompanyId: inativa.id,
      });

      const response = await login(user).expect(200);

      expect(setCookie(response, ACTIVE_COMPANY_COOKIE)?.value).toBe(
        alfa.id.toString(),
      );
    });

    it('sem empresa disponível: apaga o cookie de uma sessão anterior', async () => {
      const user = await givenUser([inativa]);

      const response = await login(user)
        .set('Cookie', `${ACTIVE_COMPANY_COOKIE}=${alfa.id.toString()}`)
        .expect(200);

      expect(setCookie(response, ACTIVE_COMPANY_COOKIE)?.value).toBe('');
    });

    it('o logout apaga o cookie', async () => {
      const user = await givenUser([alfa]);
      const session = await sessionFor(user);

      const response = await http()
        .post('/auth/logout')
        .set('Origin', WEB_URL)
        .set('Cookie', withCompany(session, alfa.id.toString()))
        .expect(204);

      expect(setCookie(response, ACTIVE_COMPANY_COOKIE)?.value).toBe('');
    });
  });

  describe('GET /me/companies', () => {
    it('lista as empresas disponíveis e a ativa', async () => {
      const user = await givenUser([bravo, alheia, alfa, inativa]);
      // `alheia` está vinculada aqui: só não é de outro usuário.
      const session = await sessionFor(user);

      const response = await http()
        .get('/me/companies')
        .set('Cookie', withCompany(session, bravo.id.toString()))
        .expect(200);

      const body = myCompaniesResponseSchema.parse(response.body);
      expect(body.companies.map((company) => company.id)).toEqual([
        alfa.id.toString(),
        alheia.id.toString(),
        bravo.id.toString(),
      ]);
      expect(body.activeCompanyId).toBe(bravo.id.toString());
      // A seleção vale: não regrava o cookie.
      expect(setCookie(response, ACTIVE_COMPANY_COOKIE)).toBeUndefined();
    });

    it('seleção indisponível: cai na próxima e grava o cookie', async () => {
      const user = await givenUser([alfa, bravo]);
      const session = await sessionFor(user);

      const response = await http()
        .get('/me/companies')
        .set('Cookie', withCompany(session, alheia.id.toString()))
        .expect(200);

      expect(response.body.activeCompanyId).toBe(alfa.id.toString());
      expect(setCookie(response, ACTIVE_COMPANY_COOKIE)?.value).toBe(
        alfa.id.toString(),
      );
    });

    it('sem empresas: lista vazia e nenhuma ativa', async () => {
      const user = await givenUser([]);

      const response = await http()
        .get('/me/companies')
        .set('Cookie', await sessionFor(user))
        .expect(200);

      expect(response.body).toEqual({ companies: [], activeCompanyId: null });
    });

    it('sem sessão: 401', async () => {
      await http().get('/me/companies').expect(401);
    });
  });

  describe('PUT /me/active-company', () => {
    it('troca a empresa, grava o cookie e lembra a última usada', async () => {
      const user = await givenUser([alfa, bravo], { lastCompanyId: alfa.id });
      const session = await sessionFor(user);

      const response = await http()
        .put('/me/active-company')
        .set('Origin', WEB_URL)
        .set('Cookie', withCompany(session, alfa.id.toString()))
        .send({ companyId: bravo.id.toString() })
        .expect(200);

      expect(response.body.activeCompanyId).toBe(bravo.id.toString());
      expect(setCookie(response, ACTIVE_COMPANY_COOKIE)?.value).toBe(
        bravo.id.toString(),
      );
      const saved = await users.findById(user.id.toString());
      expect(saved?.lastCompanyId?.toString()).toBe(bravo.id.toString());
      // Preferência, não edição: o `updated_at` não muda (sem conflito com a
      // edição de um admin).
      expect(saved?.updatedAt).toEqual(user.updatedAt);

      // O próximo login começa nela.
      const next = await login(user).expect(200);
      expect(setCookie(next, ACTIVE_COMPANY_COOKIE)?.value).toBe(
        bravo.id.toString(),
      );
    });

    it.each([
      ['não vinculada', () => alheia],
      ['desativada', () => inativa],
      ['que não existe', () => ({ id: new UniqueEntityID(randomUUID()) })],
    ])('recusa empresa %s com 403', async (_, target) => {
      const user = await givenUser([alfa, inativa]);
      const session = await sessionFor(user);

      const response = await http()
        .put('/me/active-company')
        .set('Origin', WEB_URL)
        .set('Cookie', session)
        .send({ companyId: target().id.toString() })
        .expect(403);

      expect(setCookie(response, ACTIVE_COMPANY_COOKIE)).toBeUndefined();
    });

    it('id que não é UUID: 400', async () => {
      const user = await givenUser([alfa]);

      await http()
        .put('/me/active-company')
        .set('Origin', WEB_URL)
        .set('Cookie', await sessionFor(user))
        .send({ companyId: 'alfa' })
        .expect(400);
    });

    it('vindo de outra origem: 403 (CSRF)', async () => {
      const user = await givenUser([alfa, bravo]);

      await http()
        .put('/me/active-company')
        .set('Origin', 'https://evil.test')
        .set('Cookie', await sessionFor(user))
        .send({ companyId: bravo.id.toString() })
        .expect(403);
    });
  });

  describe('escopo por empresa (@CompanyScoped)', () => {
    function scoped(path: string, cookie: string) {
      return http().get(`/test-scope/records${path}`).set('Cookie', cookie);
    }

    function expectUnavailable(response: request.Response) {
      expect(response.status).toBe(403);
      expect(response.body.code).toBe(ACTIVE_COMPANY_UNAVAILABLE);
    }

    it('só os dados da empresa ativa; trocar de empresa troca os dados', async () => {
      const user = await givenUser([alfa, bravo]);
      const session = await sessionFor(user);

      const deAlfa = await scoped(
        '',
        withCompany(session, alfa.id.toString()),
      ).expect(200);
      const deBravo = await scoped(
        '',
        withCompany(session, bravo.id.toString()),
      ).expect(200);

      expect(deAlfa.body.companyId).toBe(alfa.id.toString());
      expect(
        deAlfa.body.records.every(
          (record: TestRecord) => record.companyId === alfa.id.toString(),
        ),
      ).toBe(true);
      expect(deAlfa.body.records).toHaveLength(2);
      expect(deBravo.body.records).toEqual([
        records.find((record) => record.companyId === bravo.id.toString()),
      ]);
    });

    it('a tela mostrando outra empresa (trocada em outra aba): 409', async () => {
      const user = await givenUser([alfa, bravo]);
      // O cookie (de todas as abas) já está na Bravo.
      const cookie = withCompany(await sessionFor(user), bravo.id.toString());

      const stale = await scoped('', cookie)
        .set(ACTIVE_COMPANY_HEADER, alfa.id.toString())
        .expect(409);
      expect(stale.body.code).toBe(ACTIVE_COMPANY_CHANGED);

      // A tela atualizada manda a empresa certa (qualquer caixa).
      const fresh = await scoped('', cookie)
        .set(ACTIVE_COMPANY_HEADER, bravo.id.toString().toUpperCase())
        .expect(200);
      expect(fresh.body.companyId).toBe(bravo.id.toString());
    });

    it('registro de outra empresa pelo id: 404', async () => {
      const user = await givenUser([alfa, bravo]);
      const session = await sessionFor(user);
      const deBravo = records.find(
        (record) => record.companyId === bravo.id.toString(),
      )!;

      await scoped(
        `/${deBravo.id}`,
        withCompany(session, bravo.id.toString()),
      ).expect(200);
      await scoped(
        `/${deBravo.id}`,
        withCompany(session, alfa.id.toString()),
      ).expect(404);
    });

    it('sem empresa selecionada: 403 com o code', async () => {
      const user = await givenUser([alfa]);

      expectUnavailable(await scoped('', await sessionFor(user)));
    });

    it('cookie trocado para empresa não vinculada: 403', async () => {
      const user = await givenUser([alfa]);
      const session = await sessionFor(user);

      expectUnavailable(
        await scoped('', withCompany(session, alheia.id.toString())),
      );
      expectUnavailable(await scoped('', withCompany(session, 'qualquer')));
    });

    it('admin sem vínculo também não acessa', async () => {
      const admin = await givenUser([], { isAdmin: true });
      const session = await sessionFor(admin);

      expectUnavailable(
        await scoped('', withCompany(session, alfa.id.toString())),
      );
    });

    it('desvinculado durante o uso: perde o acesso na próxima requisição', async () => {
      const user = await givenUser([alfa, bravo]);
      const cookie = withCompany(await sessionFor(user), alfa.id.toString());
      await scoped('', cookie).expect(200);

      const loaded = (await users.findById(user.id.toString()))!;
      loaded.changeCompanies([bravo.id]);
      await users.save(loaded);

      expectUnavailable(await scoped('', cookie));
    });

    it('empresa desativada durante o uso: perde o acesso na próxima requisição', async () => {
      const temporaria = await givenCompany({ name: 'Temporária' });
      const user = await givenUser([temporaria, alfa]);
      const cookie = withCompany(
        await sessionFor(user),
        temporaria.id.toString(),
      );
      await scoped('', cookie).expect(200);

      const loaded = (await companies.findById(temporaria.id.toString()))!;
      loaded.deactivate();
      await companies.save(loaded);

      expectUnavailable(await scoped('', cookie));
      // O web busca as empresas de novo e cai na próxima disponível.
      const response = await http()
        .get('/me/companies')
        .set('Cookie', cookie)
        .expect(200);
      expect(response.body.activeCompanyId).toBe(alfa.id.toString());
    });
  });
});
