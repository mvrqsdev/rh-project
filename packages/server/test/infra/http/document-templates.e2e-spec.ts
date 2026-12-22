import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { SessionService } from '@nestjs/authentication';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import {
  ACTIVE_COMPANY_UNAVAILABLE,
  type DocumentTemplateDTO,
  type DocumentTemplateRequest,
  documentTemplateListResponseSchema,
  documentTemplateResponseSchema,
} from '@rh/contracts';
import request from 'supertest';
import { CompaniesRepository } from '../../../src/domain/companies/application/repositories/companies-repository';
import type { Company } from '../../../src/domain/companies/enterprise/entities/company';
import { UsersRepository } from '../../../src/domain/users/application/repositories/users-repository';
import { User } from '../../../src/domain/users/enterprise/entities/user';
import { UserCompanyList } from '../../../src/domain/users/enterprise/entities/user-company-list';
import { AppModule } from '../../../src/infra/app.module';
import { configureApp } from '../../../src/infra/configure-app';
import { ACTIVE_COMPANY_COOKIE } from '../../../src/infra/http/company-scope/active-company-cookie';
import { makeCompany } from '../../factories/make-company';

const WEB_URL = 'http://localhost:3000';

type Method = 'get' | 'post' | 'put' | 'delete';

describe('Templates de documentação (e2e)', () => {
  let app: INestApplication | undefined;
  let sessions: SessionService;
  let users: UsersRepository;
  let companies: CompaniesRepository;
  let acme: Company;
  let bravo: Company;
  /** Admin sem empresa: mantém os globais, não vê dados do RH. */
  let admin: string;
  /** RH da Acme. */
  let rhAcme: string;
  /** RH da Bravo. */
  let rhBravo: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    const nestApp = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(nestApp);
    await nestApp.init();
    app = nestApp;

    sessions = moduleRef.get(SessionService);
    users = moduleRef.get(UsersRepository);
    companies = moduleRef.get(CompaniesRepository);

    acme = makeCompany({ name: `Acme ${randomUUID().slice(0, 8)}` });
    bravo = makeCompany({ name: `Bravo ${randomUUID().slice(0, 8)}` });
    await companies.create(acme);
    await companies.create(bravo);

    admin = await sessionFor(await givenUser([], true));
    rhAcme = withCompany(await sessionFor(await givenUser([acme])), acme);
    rhBravo = withCompany(await sessionFor(await givenUser([bravo])), bravo);
  });

  afterAll(async () => {
    await app?.close();
  });

  async function givenUser(linked: Company[], isAdmin = false): Promise<User> {
    const user = User.create({
      name: 'Maria',
      email: `e2e-${randomUUID()}@rh.test`,
      // Sem senha (a sessão é aberta direto), mas já ativo.
      status: 'ACTIVE',
      isAdmin,
      companies: new UserCompanyList(linked.map((company) => company.id)),
    });
    await users.create(user);
    return user;
  }

  async function sessionFor(user: User): Promise<string> {
    const { cookie } = await sessions.create(user.id.toString());
    return cookie.split(';')[0];
  }

  function withCompany(session: string, company: Company): string {
    return `${session}; ${ACTIVE_COMPANY_COOKIE}=${company.id.toString()}`;
  }

  /** Requisição vinda do web, com os cookies de quem faz. */
  function as(cookie: string, method: Method, path: string) {
    return request(app!.getHttpServer())
      [method](path)
      .set('Cookie', cookie)
      .set('Origin', WEB_URL);
  }

  function body(
    override: Partial<DocumentTemplateRequest> = {},
  ): DocumentTemplateRequest {
    return {
      name: `Básica ${randomUUID().slice(0, 8)}`,
      documents: [
        { label: 'RG', key: 'rg', instruction: 'Frente e verso.' },
        { label: 'CPF', key: 'cpf', maxFiles: 2 },
      ],
      ...override,
    };
  }

  async function givenGlobal(
    override: Partial<DocumentTemplateRequest> = {},
  ): Promise<DocumentTemplateDTO> {
    const response = await as(admin, 'post', '/global-document-templates')
      .send(body(override))
      .expect(201);
    return documentTemplateResponseSchema.parse(response.body).template;
  }

  async function givenOwn(
    cookie: string,
    override: Partial<DocumentTemplateRequest> = {},
  ): Promise<DocumentTemplateDTO> {
    const response = await as(cookie, 'post', '/document-templates')
      .send(body(override))
      .expect(201);
    return documentTemplateResponseSchema.parse(response.body).template;
  }

  async function listNames(cookie: string, path: string, name: string) {
    const response = await as(
      cookie,
      'get',
      `${path}?name=${encodeURIComponent(name)}`,
    ).expect(200);
    return documentTemplateListResponseSchema
      .parse(response.body)
      .templates.map((template) => `${template.scope}:${template.name}`);
  }

  describe('globais (TI)', () => {
    it('o admin cria, lista, lê, edita e exclui', async () => {
      const created = await givenGlobal();

      expect(created).toMatchObject({
        scope: 'global',
        documents: [
          {
            label: 'RG',
            key: 'rg',
            instruction: 'Frente e verso.',
            maxFiles: 1,
          },
          { label: 'CPF', key: 'cpf', instruction: null, maxFiles: 2 },
        ],
      });
      expect(
        await listNames(admin, '/global-document-templates', created.name),
      ).toEqual([`global:${created.name}`]);
      await as(admin, 'get', `/global-document-templates/${created.id}`).expect(
        200,
      );

      const edited = await as(
        admin,
        'put',
        `/global-document-templates/${created.id}`,
      )
        .send(
          body({
            name: `${created.name} v2`,
            documents: [{ label: 'CNH', key: 'cnh' }],
          }),
        )
        .expect(200);
      expect(edited.body).toMatchObject({
        template: {
          name: `${created.name} v2`,
          documents: [{ key: 'cnh' }],
        },
      });

      await as(
        admin,
        'delete',
        `/global-document-templates/${created.id}`,
      ).expect(204);
      await as(admin, 'get', `/global-document-templates/${created.id}`).expect(
        404,
      );
    });

    it.each<[Method, string]>([
      ['get', ''],
      ['post', ''],
      ['get', '/:id'],
      ['put', '/:id'],
      ['delete', '/:id'],
    ])('quem não é admin recebe 403 (%s %s)', async (method, suffix) => {
      const global = await givenGlobal();

      await as(
        rhAcme,
        method,
        `/global-document-templates${suffix.replace(':id', global.id)}`,
      )
        .send(body())
        .expect(403);
    });

    it('sem sessão: 401', async () => {
      await request(app!.getHttpServer())
        .get('/global-document-templates')
        .expect(401);
    });

    it('um template de empresa não aparece nas rotas da TI (404)', async () => {
      const own = await givenOwn(rhAcme);

      await as(admin, 'get', `/global-document-templates/${own.id}`).expect(
        404,
      );
      await as(admin, 'put', `/global-document-templates/${own.id}`)
        .send(body())
        .expect(404);
    });
  });

  describe('na empresa (RH)', () => {
    it('global aparece para o RH de todas as empresas, somente leitura', async () => {
      const global = await givenGlobal();

      for (const rh of [rhAcme, rhBravo]) {
        expect(await listNames(rh, '/document-templates', global.name)).toEqual(
          [`global:${global.name}`],
        );
        await as(rh, 'get', `/document-templates/${global.id}`).expect(200);
        await as(rh, 'put', `/document-templates/${global.id}`)
          .send(body())
          .expect(403);
        await as(rh, 'delete', `/document-templates/${global.id}`).expect(403);
      }
      await as(admin, 'get', `/global-document-templates/${global.id}`).expect(
        200,
      );
    });

    it('template da empresa não aparece em outra empresa (404)', async () => {
      const own = await givenOwn(rhAcme);

      expect(await listNames(rhAcme, '/document-templates', own.name)).toEqual([
        `company:${own.name}`,
      ]);
      expect(await listNames(rhBravo, '/document-templates', own.name)).toEqual(
        [],
      );
      await as(rhBravo, 'get', `/document-templates/${own.id}`).expect(404);
      await as(rhBravo, 'put', `/document-templates/${own.id}`)
        .send(body())
        .expect(404);
      await as(rhBravo, 'delete', `/document-templates/${own.id}`).expect(404);
      await as(rhAcme, 'get', `/document-templates/${own.id}`).expect(200);
    });

    it('lista globais e da empresa juntos, pelo nome', async () => {
      const tag = randomUUID().slice(0, 8);
      await givenGlobal({ name: `Bravo ${tag}` });
      await givenOwn(rhAcme, { name: `Alfa ${tag}` });
      await givenOwn(rhBravo, { name: `Alheia ${tag}` });

      expect(await listNames(rhAcme, '/document-templates', tag)).toEqual([
        `company:Alfa ${tag}`,
        `global:Bravo ${tag}`,
      ]);
    });

    it('reordenar, adicionar e remover documentos persiste', async () => {
      const own = await givenOwn(rhAcme, {
        documents: [
          { label: 'RG', key: 'rg' },
          { label: 'CPF', key: 'cpf' },
          { label: 'CNH', key: 'cnh' },
        ],
      });
      const [rg, , cnh] = own.documents;

      await as(rhAcme, 'put', `/document-templates/${own.id}`)
        .send({
          name: own.name,
          documents: [
            { id: cnh.id, label: 'CNH', key: 'cnh', maxFiles: 2 },
            { label: 'Comprovante de residência', key: 'comprovante' },
            { id: rg.id, label: 'RG', key: 'rg' },
          ],
        })
        .expect(200);

      const response = await as(
        rhAcme,
        'get',
        `/document-templates/${own.id}`,
      ).expect(200);
      const { template } = documentTemplateResponseSchema.parse(response.body);
      expect(
        template.documents.map((document) => [document.key, document.maxFiles]),
      ).toEqual([
        ['cnh', 2],
        ['comprovante', 1],
        ['rg', 1],
      ]);
      expect(template.documents[0].id).toBe(cnh.id);
      expect(template.documents[2].id).toBe(rg.id);
      expect(template.updatedAt).not.toBeNull();
    });

    it('excluir tira o template da lista', async () => {
      const own = await givenOwn(rhAcme);

      await as(rhAcme, 'delete', `/document-templates/${own.id}`).expect(204);

      expect(await listNames(rhAcme, '/document-templates', own.name)).toEqual(
        [],
      );
    });

    it('sem empresa ativa: 403 ACTIVE_COMPANY_UNAVAILABLE', async () => {
      const response = await as(admin, 'get', '/document-templates').expect(
        403,
      );

      expect(response.body).toMatchObject({ code: ACTIVE_COMPANY_UNAVAILABLE });
    });
  });

  describe('validação', () => {
    it.each<[string, Record<string, unknown>]>([
      [
        'chave repetida',
        body({
          documents: [
            { label: 'RG', key: 'rg' },
            { label: 'RG 2', key: 'rg' },
          ],
        }),
      ],
      ['chave inválida', body({ documents: [{ label: 'RG', key: 'R G' }] })],
      ['sem documentos', body({ documents: [] })],
      [
        'arquivos demais',
        body({ documents: [{ label: 'RG', key: 'rg', maxFiles: 11 }] }),
      ],
      [
        'documento de outro template',
        body({ documents: [{ id: randomUUID(), label: 'RG', key: 'rg' }] }),
      ],
    ])('%s: 400', async (_, payload) => {
      await as(rhAcme, 'post', '/document-templates').send(payload).expect(400);
      await as(admin, 'post', '/global-document-templates')
        .send(payload)
        .expect(400);
    });

    it('nome repetido no escopo: 409; em outro escopo, pode', async () => {
      const name = `Médica ${randomUUID().slice(0, 8)}`;
      await givenOwn(rhAcme, { name });
      const other = await givenOwn(rhAcme);

      await as(rhAcme, 'post', '/document-templates')
        .send(body({ name: name.toUpperCase() }))
        .expect(409);
      await as(rhAcme, 'put', `/document-templates/${other.id}`)
        .send(body({ name }))
        .expect(409);
      await givenOwn(rhBravo, { name });
      await givenGlobal({ name });
      await as(admin, 'post', '/global-document-templates')
        .send(body({ name }))
        .expect(409);
    });

    it('nomes que só diferem em espaços repetidos: 409', async () => {
      const tag = randomUUID().slice(0, 8);
      await givenOwn(rhAcme, { name: `Documentação Básica ${tag}` });

      await as(rhAcme, 'post', '/document-templates')
        .send(body({ name: `  documentação   básica ${tag} ` }))
        .expect(409);
    });

    it('o mesmo documento duas vezes no PUT: 400', async () => {
      const own = await givenOwn(rhAcme);
      const [rg] = own.documents;

      await as(rhAcme, 'put', `/document-templates/${own.id}`)
        .send({
          name: own.name,
          documents: [
            { id: rg.id, label: 'RG', key: 'rg' },
            { id: rg.id, label: 'RG 2', key: 'rg2' },
          ],
        })
        .expect(400);
    });

    it('PUT com documento de outro template (de outra empresa ou global): 409, nada muda', async () => {
      const own = await givenOwn(rhAcme);
      const alien = await givenOwn(rhBravo);
      const global = await givenGlobal();

      for (const foreign of [alien.documents[0], global.documents[0]]) {
        const response = await as(
          rhAcme,
          'put',
          `/document-templates/${own.id}`,
        )
          .send({
            name: own.name,
            documents: [{ id: foreign.id, label: 'Roubado', key: 'roubado' }],
          })
          .expect(409);
        expect(response.body.message).toMatch(/Recarregue/);
      }

      const after = await as(
        rhAcme,
        'get',
        `/document-templates/${own.id}`,
      ).expect(200);
      expect(after.body.template.documents).toEqual(own.documents);
      const alienAfter = await as(
        rhBravo,
        'get',
        `/document-templates/${alien.id}`,
      ).expect(200);
      expect(alienAfter.body.template.documents).toEqual(alien.documents);
    });

    it('PUT de uma tela aberta antes de outra pessoa remover um documento: 409', async () => {
      const own = await givenOwn(rhAcme);
      const [rg, cpf] = own.documents;
      // Outra pessoa remove o CPF.
      await as(rhAcme, 'put', `/document-templates/${own.id}`)
        .send({
          name: own.name,
          documents: [{ id: rg.id, label: 'RG', key: 'rg' }],
        })
        .expect(200);

      // A tela antiga ainda manda o CPF.
      await as(rhAcme, 'put', `/document-templates/${own.id}`)
        .send({
          name: own.name,
          documents: [
            { id: rg.id, label: 'RG', key: 'rg' },
            { id: cpf.id, label: 'CPF', key: 'cpf' },
          ],
        })
        .expect(409);
    });

    it('id que não é UUID: 404', async () => {
      await as(rhAcme, 'get', '/document-templates/123').expect(404);
      await as(admin, 'get', '/global-document-templates/123').expect(404);
    });
  });
});
