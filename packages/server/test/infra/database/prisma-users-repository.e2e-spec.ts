import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ConcurrentUpdateError } from '../../../src/core/errors/errors/concurrent-update-error';
import { CompaniesRepository } from '../../../src/domain/companies/application/repositories/companies-repository';
import type { Company } from '../../../src/domain/companies/enterprise/entities/company';
import { UsersRepository } from '../../../src/domain/users/application/repositories/users-repository';
import { UserAlreadyExistsError } from '../../../src/domain/users/application/services/errors/user-already-exists-error';
import { User } from '../../../src/domain/users/enterprise/entities/user';
import { USER_CREATED } from '../../../src/domain/users/enterprise/events/first-access-issued';
import { AppModule } from '../../../src/infra/app.module';
import { PrismaService } from '../../../src/infra/database/prisma/prisma.service';
import { makeCompany } from '../../factories/make-company';

// Os arquivos e2e dividem o mesmo banco: e-mails, nomes e tokens únicos por
// teste, e as buscas filtram por um marcador do teste.
const unique = () => randomUUID().slice(0, 8);

describe('PrismaUsersRepository (e2e)', () => {
  let app: INestApplication | undefined;
  let users: UsersRepository;
  let companies: CompaniesRepository;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();

    users = moduleRef.get(UsersRepository);
    companies = moduleRef.get(CompaniesRepository);
    prisma = moduleRef.get(PrismaService);
  });

  afterAll(async () => {
    await app?.close();
  });

  async function givenCompany(override: Partial<Company['props']> = {}) {
    const company = makeCompany(override);
    await companies.create(company);
    return company;
  }

  function invite(companyIds: Company[] = [], name = `Maria ${unique()}`) {
    const token = unique();
    return User.invite(
      {
        name,
        email: `${unique()}@exemplo.com`,
        isAdmin: false,
        companyIds: companyIds.map((company) => company.id),
      },
      {
        token,
        hash: `hash-${token}`,
        expiresAt: new Date(Date.now() + 60_000),
      },
    );
  }

  async function linkedCompanyIds(userId: string): Promise<string[]> {
    const rows = await prisma.userCompany.findMany({
      where: { userId },
      orderBy: { companyId: 'asc' },
    });
    return rows.map((row) => row.companyId);
  }

  it('cria com os vínculos e o link de primeiro acesso, e grava o UserCreated no outbox', async () => {
    const [a, b] = [await givenCompany(), await givenCompany()];
    const user = invite([a, b]);

    await users.create(user);

    const found = await users.findById(user.id.toString());
    expect(found?.status).toBe('PENDING_FIRST_ACCESS');
    expect(found?.firstAccessToken).toEqual(user.firstAccessToken);
    expect(found?.companyIds.map(String).sort()).toEqual(
      [a.id.toString(), b.id.toString()].sort(),
    );
    expect(user.domainEvents).toEqual([]);

    const messages = await prisma.$queryRawUnsafe<{ topic: string }[]>(
      'SELECT topic FROM nest_outbox.messages WHERE key = $1',
      user.id.toString(),
    );
    expect(messages).toEqual([{ topic: USER_CREATED }]);
  });

  it('salva só a diferença dos vínculos', async () => {
    const [kept, removed, added] = [
      await givenCompany(),
      await givenCompany(),
      await givenCompany(),
    ];
    const user = invite([kept, removed]);
    await users.create(user);

    const loaded = await users.findById(user.id.toString());
    loaded!.changeCompanies([kept.id, added.id]);
    await users.save(loaded!);

    expect(await linkedCompanyIds(user.id.toString())).toEqual(
      [kept.id.toString(), added.id.toString()].sort(),
    );

    // Salvar de novo, sem mudança nos vínculos, não mexe neles.
    loaded!.rename('Outro nome');
    await users.save(loaded!);
    expect(await linkedCompanyIds(user.id.toString())).toHaveLength(2);
  });

  it('acha pelo hash do link de primeiro acesso, e não acha depois do primeiro acesso', async () => {
    const user = invite();
    await users.create(user);
    const hash = user.firstAccessToken!.hash;

    const found = await users.findByFirstAccessTokenHash(hash);
    expect(found?.id.equals(user.id)).toBe(true);

    found!.completeFirstAccess('hash-da-senha');
    await users.save(found!);

    expect(await users.findByFirstAccessTokenHash(hash)).toBeNull();
    const active = await users.findById(user.id.toString());
    expect(active?.status).toBe('ACTIVE');
    expect(active?.passwordHash).toBe('hash-da-senha');
  });

  it('e-mail de outro usuário vira UserAlreadyExistsError, no create e no save', async () => {
    const first = invite();
    await users.create(first);

    const duplicate = invite();
    duplicate.changeEmail(first.email.toUpperCase());
    await expect(users.create(duplicate)).rejects.toBeInstanceOf(
      UserAlreadyExistsError,
    );

    const other = invite();
    await users.create(other);
    const loaded = await users.findById(other.id.toString());
    loaded!.changeEmail(first.email);
    await expect(users.save(loaded!)).rejects.toBeInstanceOf(
      UserAlreadyExistsError,
    );
  });

  it('recusa o save de quem foi alterado por outra requisição (o mesmo link usado duas vezes)', async () => {
    const user = invite();
    await users.create(user);

    const first = await users.findById(user.id.toString());
    const second = await users.findById(user.id.toString());
    first!.completeFirstAccess('senha-1');
    second!.completeFirstAccess('senha-2');

    await users.save(first!);
    await expect(users.save(second!)).rejects.toBeInstanceOf(
      ConcurrentUpdateError,
    );
    expect((await users.findById(user.id.toString()))?.passwordHash).toBe(
      'senha-1',
    );
  });

  it('lista em ordem de nome, com filtro por nome ou e-mail, status e empresa', async () => {
    const tag = unique();
    const company = await givenCompany();
    const carla = invite([company], `Carla ${tag}`);
    const ana = invite([], `Ana ${tag}`);
    const bruno = invite([company], `Bruno ${tag}`);
    bruno.deactivate();
    for (const user of [carla, ana, bruno]) {
      await users.create(user);
    }

    const names = async (params: Parameters<UsersRepository['findMany']>[0]) =>
      (await users.findMany(params)).items.map((user) => user.name);

    expect(await names({ page: 1, perPage: 10, search: tag })).toEqual([
      `Ana ${tag}`,
      `Bruno ${tag}`,
      `Carla ${tag}`,
    ]);
    expect(
      await users.findMany({ page: 2, perPage: 2, search: tag }),
    ).toMatchObject({ total: 3, items: [expect.anything()] });
    expect(
      await names({ page: 1, perPage: 10, search: ana.email.toUpperCase() }),
    ).toEqual([`Ana ${tag}`]);
    expect(
      await names({ page: 1, perPage: 10, search: tag, status: 'INACTIVE' }),
    ).toEqual([`Bruno ${tag}`]);
    expect(
      await names({
        page: 1,
        perPage: 10,
        companyId: company.id.toString(),
      }),
    ).toEqual([`Bruno ${tag}`, `Carla ${tag}`]);
  });

  it('não trata "%" e "_" da busca como curingas, e ignora empresa que não é UUID', async () => {
    expect(
      (await users.findMany({ page: 1, perPage: 10, search: '%' })).total,
    ).toBe(0);
    expect(
      (await users.findMany({ page: 1, perPage: 10, companyId: 'x' })).total,
    ).toBe(0);
  });

  it('findManyByIds das empresas ignora ids que não existem ou não são UUID', async () => {
    const company = await givenCompany();

    const found = await companies.findManyByIds([
      company.id.toString(),
      randomUUID(),
      'nao-e-uuid',
    ]);

    expect(found.map((item) => item.id.toString())).toEqual([
      company.id.toString(),
    ]);
  });
});
