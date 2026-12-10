import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { SessionService } from '@nestjs/authentication';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import {
  type CompanyDTO,
  companyListResponseSchema,
  companyResponseSchema,
  MAX_COMPANY_LOGO_BYTES,
} from '@rh/contracts';
import request from 'supertest';
import { UsersRepository } from '../../../src/domain/users/application/repositories/users-repository';
import { User } from '../../../src/domain/users/enterprise/entities/user';
import { FileStorage } from '../../../src/domain/shared/application/storage/file-storage';
import { AppModule } from '../../../src/infra/app.module';
import { configureApp } from '../../../src/infra/configure-app';
import { PrismaService } from '../../../src/infra/database/prisma/prisma.service';
import { makeCnpj } from '../../factories/make-cnpj';

const WEB_URL = 'http://localhost:3000';

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff, 0xe0];

/** Um arquivo com a assinatura do tipo e `size` bytes no total. */
function fileWith(signature: number[], size = 64): Buffer {
  const file = Buffer.alloc(size, 0x20);
  Buffer.from(signature).copy(file);
  return file;
}

/** `12.345.678/0001-95`: o CNPJ com máscara, como o web manda. */
function masked(cnpj: string): string {
  return cnpj.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, '$1.$2.$3/$4-$5');
}

describe('Empresas (e2e)', () => {
  let app: INestApplication | undefined;
  let users: UsersRepository;
  let sessions: SessionService;
  let storage: FileStorage;
  let prisma: PrismaService;
  let adminCookie: string;
  let userCookie: string;
  // Logos gravadas pelos testes, apagadas do storage no fim.
  const createdCompanyIds: string[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    const nestApp = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(nestApp);
    await nestApp.init();
    app = nestApp;

    users = moduleRef.get(UsersRepository);
    sessions = moduleRef.get(SessionService);
    storage = moduleRef.get(FileStorage);
    prisma = moduleRef.get(PrismaService);

    adminCookie = await cookieFor(await givenUser({ isAdmin: true }));
    userCookie = await cookieFor(await givenUser());
  });

  afterAll(async () => {
    if (prisma) {
      const companies = await prisma.company.findMany({
        where: { id: { in: createdCompanyIds } },
        select: { logoKey: true },
      });
      for (const { logoKey } of companies) {
        if (logoKey) await storage.delete(logoKey);
      }
    }
    await app?.close();
  });

  async function givenUser(
    overrides: Partial<Parameters<typeof User.create>[0]> = {},
  ): Promise<User> {
    const user = User.create({
      name: 'Maria',
      email: `e2e-${randomUUID()}@rh.test`,
      // Sem senha (a sessão é aberta direto), mas já ativo.
      status: 'ACTIVE',
      ...overrides,
    });
    await users.create(user);
    return user;
  }

  async function cookieFor(user: User): Promise<string> {
    const { cookie } = await sessions.create(user.id.toString());
    return cookie.split(';')[0];
  }

  /** Requisição de admin, vinda do web. */
  function asAdmin(method: 'get' | 'post' | 'put' | 'patch', path: string) {
    return request(app!.getHttpServer())
      [method](path)
      .set('Cookie', adminCookie)
      .set('Origin', WEB_URL);
  }

  async function givenCompany(name = `Empresa ${randomUUID()}`) {
    const response = await asAdmin('post', '/companies')
      .send({ name, cnpj: masked(makeCnpj()) })
      .expect(201);
    const { company } = companyResponseSchema.parse(response.body);
    createdCompanyIds.push(company.id);
    return company;
  }

  function uploadLogo(
    companyId: string,
    file: Buffer,
    { contentType, filename }: { contentType: string; filename: string },
  ) {
    return asAdmin('put', `/companies/${companyId}/logo`).attach('logo', file, {
      contentType,
      filename,
    });
  }

  describe('acesso', () => {
    it('401 sem sessão e 403 para quem não é admin', async () => {
      const http = request(app!.getHttpServer());

      await http.get('/companies').expect(401);
      await http.get('/companies').set('Cookie', userCookie).expect(403);
      await http
        .post('/companies')
        .set('Cookie', userCookie)
        .set('Origin', WEB_URL)
        .send({ name: 'Acme', cnpj: masked(makeCnpj()) })
        .expect(403);
    });
  });

  describe('POST /companies', () => {
    it('cria a empresa ativa, sem logo, com o CNPJ sem máscara', async () => {
      const cnpj = makeCnpj();

      const response = await asAdmin('post', '/companies')
        .send({ name: '  Acme Ltda  ', cnpj: masked(cnpj) })
        .expect(201);

      const { company } = companyResponseSchema.parse(response.body);
      createdCompanyIds.push(company.id);
      expect(company).toMatchObject({
        name: 'Acme Ltda',
        cnpj,
        logoUrl: null,
        isActive: true,
        updatedAt: null,
      });
    });

    it('400 para CNPJ com dígito errado, com a mensagem do domínio', async () => {
      const response = await asAdmin('post', '/companies')
        .send({ name: 'Acme', cnpj: '12.345.678/0001-00' })
        .expect(400);

      expect(response.body.message).toBe('CNPJ inválido: 12.345.678/0001-00.');
    });

    it('400 para corpo fora do contrato', async () => {
      await asAdmin('post', '/companies')
        .send({ name: '   ', cnpj: masked(makeCnpj()) })
        .expect(400);
      await asAdmin('post', '/companies').send({ name: 'Acme' }).expect(400);
    });

    it('409 para CNPJ já cadastrado, com ou sem máscara', async () => {
      const company = await givenCompany();

      const response = await asAdmin('post', '/companies')
        .send({ name: 'Outra', cnpj: company.cnpj })
        .expect(409);
      await asAdmin('post', '/companies')
        .send({ name: 'Outra', cnpj: masked(company.cnpj) })
        .expect(409);

      expect(response.body.message).toContain('Já existe uma empresa');
    });
  });

  describe('GET /companies/:id', () => {
    it('devolve a empresa, ou 404', async () => {
      const company = await givenCompany();

      const response = await asAdmin('get', `/companies/${company.id}`).expect(
        200,
      );
      expect(companyResponseSchema.parse(response.body).company).toEqual(
        company,
      );

      await asAdmin('get', `/companies/${randomUUID()}`).expect(404);
      await asAdmin('get', '/companies/nao-e-um-uuid').expect(404);
    });
  });

  describe('PUT /companies/:id', () => {
    it('edita nome e CNPJ', async () => {
      const company = await givenCompany();
      const cnpj = makeCnpj();

      const response = await asAdmin('put', `/companies/${company.id}`)
        .send({ name: 'Nome novo', cnpj })
        .expect(200);

      const edited = companyResponseSchema.parse(response.body).company;
      expect(edited).toMatchObject({ id: company.id, name: 'Nome novo', cnpj });
      expect(edited.updatedAt).not.toBeNull();
    });

    it('409 para o CNPJ de outra empresa, 404 para empresa que não existe', async () => {
      const company = await givenCompany();
      const other = await givenCompany();

      await asAdmin('put', `/companies/${company.id}`)
        .send({ name: company.name, cnpj: other.cnpj })
        .expect(409);
      await asAdmin('put', `/companies/${randomUUID()}`)
        .send({ name: 'Acme', cnpj: makeCnpj() })
        .expect(404);
    });
  });

  describe('PATCH /companies/:id/status', () => {
    it('desativa e ativa de novo', async () => {
      const company = await givenCompany();

      const off = await asAdmin('patch', `/companies/${company.id}/status`)
        .send({ isActive: false })
        .expect(200);
      expect(companyResponseSchema.parse(off.body).company.isActive).toBe(
        false,
      );

      const on = await asAdmin('patch', `/companies/${company.id}/status`)
        .send({ isActive: true })
        .expect(200);
      expect(companyResponseSchema.parse(on.body).company.isActive).toBe(true);
    });

    it('400 para isActive que não é boolean', async () => {
      const company = await givenCompany();

      await asAdmin('patch', `/companies/${company.id}/status`)
        .send({ isActive: 'false' })
        .expect(400);
    });
  });

  describe('GET /companies', () => {
    it('pagina, filtra por nome e por status, em ordem de nome', async () => {
      // Um termo só deste teste: os e2e dividem o banco.
      const term = randomUUID().slice(0, 8);
      const b = await givenCompany(`B ${term}`);
      const a = await givenCompany(`a ${term}`);
      const c = await givenCompany(`C ${term}`);
      await asAdmin('patch', `/companies/${c.id}/status`)
        .send({ isActive: false })
        .expect(200);

      const firstPage = companyListResponseSchema.parse(
        (
          await asAdmin('get', '/companies')
            .query({ name: term.toUpperCase(), perPage: '2' })
            .expect(200)
        ).body,
      );
      expect(firstPage.companies.map((company) => company.id)).toEqual([
        a.id,
        b.id,
      ]);
      expect(firstPage).toMatchObject({ total: 3, page: 1, perPage: 2 });

      const secondPage = companyListResponseSchema.parse(
        (
          await asAdmin('get', '/companies')
            .query({ name: term, perPage: '2', page: '2' })
            .expect(200)
        ).body,
      );
      expect(secondPage.companies.map((company) => company.id)).toEqual([c.id]);

      const inactive = companyListResponseSchema.parse(
        (
          await asAdmin('get', '/companies')
            .query({ name: term, status: 'inactive' })
            .expect(200)
        ).body,
      );
      expect(inactive.companies.map((company) => company.id)).toEqual([c.id]);

      const active = companyListResponseSchema.parse(
        (
          await asAdmin('get', '/companies')
            .query({ name: term, status: 'active' })
            .expect(200)
        ).body,
      );
      expect(active.total).toBe(2);
    });

    it('400 para query fora do contrato', async () => {
      await asAdmin('get', '/companies').query({ page: '0' }).expect(400);
      await asAdmin('get', '/companies').query({ perPage: '101' }).expect(400);
      await asAdmin('get', '/companies').query({ status: 'todas' }).expect(400);
    });
  });

  describe('PUT /companies/:id/logo', () => {
    async function download(url: string) {
      return fetch(url);
    }

    it('grava a logo, devolve URL assinada e apaga a anterior ao trocar', async () => {
      const company = await givenCompany();

      const first = await uploadLogo(company.id, fileWith(PNG_SIGNATURE), {
        contentType: 'image/png',
        filename: 'logo.png',
      }).expect(200);
      const withPng: CompanyDTO = companyResponseSchema.parse(
        first.body,
      ).company;
      expect(withPng.logoUrl).not.toBeNull();
      const pngResponse = await download(withPng.logoUrl!);
      expect(pngResponse.status).toBe(200);
      expect(pngResponse.headers.get('content-type')).toBe('image/png');

      const second = await uploadLogo(company.id, fileWith(JPEG_SIGNATURE), {
        contentType: 'image/jpeg',
        filename: 'logo.jpg',
      }).expect(200);
      const withJpeg = companyResponseSchema.parse(second.body).company;

      expect((await download(withJpeg.logoUrl!)).status).toBe(200);
      // A logo anterior saiu do storage.
      expect((await download(withPng.logoUrl!)).status).toBe(404);
      // A busca devolve a logo nova.
      const fetched = companyResponseSchema.parse(
        (await asAdmin('get', `/companies/${company.id}`).expect(200)).body,
      ).company;
      expect(new URL(fetched.logoUrl!).pathname).toBe(
        new URL(withJpeg.logoUrl!).pathname,
      );
    });

    it('400 para arquivo que não é PNG, JPG ou WebP (pelo conteúdo)', async () => {
      const company = await givenCompany();

      const response = await uploadLogo(
        company.id,
        Buffer.from('não sou uma imagem'),
        { contentType: 'image/png', filename: 'logo.png' },
      ).expect(400);

      expect(response.body.message).toBe(
        'A logo deve ser uma imagem PNG, JPG ou WebP.',
      );
    });

    it('400 para logo acima de 2 MB', async () => {
      const company = await givenCompany();

      const response = await uploadLogo(
        company.id,
        fileWith(PNG_SIGNATURE, MAX_COMPANY_LOGO_BYTES + 1),
        { contentType: 'image/png', filename: 'logo.png' },
      ).expect(400);

      expect(response.body.message).toBe('A logo deve ter até 2 MB.');
    });

    it('aceita a logo com exatamente 2 MB', async () => {
      const company = await givenCompany();

      await uploadLogo(
        company.id,
        fileWith(PNG_SIGNATURE, MAX_COMPANY_LOGO_BYTES),
        { contentType: 'image/png', filename: 'logo.png' },
      ).expect(200);
    });

    it('400 para campo de texto junto com o arquivo', async () => {
      const company = await givenCompany();

      await uploadLogo(company.id, fileWith(PNG_SIGNATURE), {
        contentType: 'image/png',
        filename: 'logo.png',
      })
        .field('extra', 'x')
        .expect(400);
    });

    it('400 sem arquivo e 404 para empresa que não existe', async () => {
      const company = await givenCompany();

      await asAdmin('put', `/companies/${company.id}/logo`).expect(400);
      await uploadLogo(randomUUID(), fileWith(PNG_SIGNATURE), {
        contentType: 'image/png',
        filename: 'logo.png',
      }).expect(404);
    });
  });
});
