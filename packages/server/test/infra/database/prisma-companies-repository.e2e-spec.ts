import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { UniqueEntityID } from '../../../src/core/entities/unique-entity-id';
import { CompaniesRepository } from '../../../src/domain/companies/application/repositories/companies-repository';
import { Company } from '../../../src/domain/companies/enterprise/entities/company';
import { Cnpj } from '../../../src/domain/companies/enterprise/entities/value-objects/cnpj';
import { CompanyAlreadyExistsError } from '../../../src/domain/companies/application/services/errors/company-already-exists-error';
import { ConcurrentUpdateError } from '../../../src/core/errors/errors/concurrent-update-error';
import { AppModule } from '../../../src/infra/app.module';
import { PrismaService } from '../../../src/infra/database/prisma/prisma.service';
import { makeCnpj } from '../../factories/make-cnpj';

// Empresa que gera um evento, só para testar a gravação no outbox: a
// `Company` real ainda não gera eventos.
class CompanyWithEvent extends Company {
  static make(cnpj: Cnpj, payload = 'ok'): CompanyWithEvent {
    const company = new CompanyWithEvent(
      {
        name: 'Acme Ltda',
        cnpj,
        logoKey: null,
        isActive: true,
        createdAt: new Date(),
        updatedAt: null,
      },
      new UniqueEntityID(),
    );
    company.addDomainEvent({
      topic: 'companies.test-event',
      payload: { companyId: company.id.toString(), value: payload },
    });
    return company;
  }
}

// CNPJ válido e aleatório por teste: os arquivos e2e dividem o mesmo banco.
function uniqueCnpj(): Cnpj {
  return Cnpj.fromTrusted(makeCnpj());
}

describe('PrismaCompaniesRepository (e2e)', () => {
  let app: INestApplication | undefined;
  let repository: CompaniesRepository;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();

    repository = moduleRef.get(CompaniesRepository);
    prisma = moduleRef.get(PrismaService);
  });

  afterAll(async () => {
    await app?.close();
  });

  function outboxMessages(key: string) {
    return prisma.$queryRawUnsafe<
      { topic: string; payload: unknown; key: string }[]
    >(
      'SELECT topic, payload, key FROM nest_outbox.messages WHERE key = $1 ORDER BY seq',
      key,
    );
  }

  it('cria a empresa e a encontra pelo id', async () => {
    const company = Company.create({ name: 'Acme Ltda', cnpj: uniqueCnpj() });

    await repository.create(company);
    const found = await repository.findById(company.id.toString());

    expect(found?.id.equals(company.id)).toBe(true);
    expect(found?.name).toBe('Acme Ltda');
    expect(found?.cnpj.equals(company.cnpj)).toBe(true);
    expect(found?.isActive).toBe(true);
    expect(found?.logoKey).toBeNull();
    expect(found?.createdAt).toEqual(company.createdAt);
    expect(found?.updatedAt).toBeNull();
  });

  it('retorna null para um id que não existe', async () => {
    expect(await repository.findById(new UniqueEntityID().toString())).toBe(
      null,
    );
  });

  it('atualiza a empresa no save', async () => {
    const company = Company.create({ name: 'Acme Ltda', cnpj: uniqueCnpj() });
    await repository.create(company);

    company.rename('Acme Indústria Ltda');
    await repository.save(company);

    const found = await repository.findById(company.id.toString());
    expect(found?.name).toBe('Acme Indústria Ltda');
    expect(found?.updatedAt).toEqual(company.updatedAt);
  });

  it('grava logo e status', async () => {
    const company = Company.create({ name: 'Acme Ltda', cnpj: uniqueCnpj() });
    await repository.create(company);

    company.changeLogo('companies/x/logo-1.png');
    company.deactivate();
    await repository.save(company);

    const found = await repository.findById(company.id.toString());
    expect(found?.logoKey).toBe('companies/x/logo-1.png');
    expect(found?.isActive).toBe(false);
  });

  it('busca pelo CNPJ', async () => {
    const company = Company.create({ name: 'Acme Ltda', cnpj: uniqueCnpj() });
    await repository.create(company);

    const found = await repository.findByCnpj(company.cnpj.value);

    expect(found?.id.equals(company.id)).toBe(true);
    expect(await repository.findByCnpj(makeCnpj())).toBeNull();
  });

  it('aceita CNPJ alfanumérico', async () => {
    const cnpj = Cnpj.fromTrusted(makeCnpj({ alphanumeric: true }));
    const company = Company.create({ name: 'Acme Ltda', cnpj });
    await repository.create(company);

    expect(
      (await repository.findByCnpj(cnpj.value))?.id.equals(company.id),
    ).toBe(true);
  });

  it('retorna null para um id que não é UUID', async () => {
    expect(await repository.findById('nao-e-uuid')).toBeNull();
  });

  it('lista paginado, pelo nome, com filtro por nome (sem diferenciar maiúsculas) e status', async () => {
    // Um marcador no nome isola as empresas deste teste no banco compartilhado.
    const tag = randomUUID().slice(0, 8);
    const names = ['Charlie', 'alfa', 'Bravo', 'Delta'];
    for (const name of names) {
      const company = Company.create({
        name: `${name} ${tag}`,
        cnpj: uniqueCnpj(),
      });
      if (name === 'Delta') company.deactivate();
      await repository.create(company);
    }

    const firstPage = await repository.findMany({
      page: 1,
      perPage: 2,
      name: tag.toUpperCase(),
    });
    const secondPage = await repository.findMany({
      page: 2,
      perPage: 2,
      name: tag,
    });
    const active = await repository.findMany({
      page: 1,
      perPage: 10,
      name: tag,
      isActive: true,
    });

    expect(firstPage.total).toBe(4);
    expect(firstPage.items.map((c) => c.name)).toEqual([
      `alfa ${tag}`,
      `Bravo ${tag}`,
    ]);
    expect(secondPage.items.map((c) => c.name)).toEqual([
      `Charlie ${tag}`,
      `Delta ${tag}`,
    ]);
    expect(active.total).toBe(3);
    expect(active.items.every((c) => c.isActive)).toBe(true);
  });

  it('busca o nome literalmente: % e _ não são curingas', async () => {
    const tag = randomUUID().slice(0, 8);
    for (const name of [
      `A_B ${tag}`,
      `AxB ${tag}`,
      `100% ${tag}`,
      `1000 ${tag}`,
    ]) {
      await repository.create(Company.create({ name, cnpj: uniqueCnpj() }));
    }

    const underscore = await repository.findMany({
      page: 1,
      perPage: 10,
      name: `A_B ${tag}`,
    });
    const percent = await repository.findMany({
      page: 1,
      perPage: 10,
      name: `100% ${tag}`,
    });

    expect(underscore.items.map((c) => c.name)).toEqual([`A_B ${tag}`]);
    expect(percent.items.map((c) => c.name)).toEqual([`100% ${tag}`]);
  });

  it('recusa sobrescrever uma alteração feita por outra requisição', async () => {
    const company = Company.create({ name: 'Acme Ltda', cnpj: uniqueCnpj() });
    await repository.create(company);
    // Duas requisições leem a mesma versão.
    const first = (await repository.findById(company.id.toString()))!;
    const second = (await repository.findById(company.id.toString()))!;

    first.changeLogo('companies/x/logo-nova.png');
    await repository.save(first);
    second.rename('Nome da outra requisição');

    await expect(repository.save(second)).rejects.toBeInstanceOf(
      ConcurrentUpdateError,
    );
    const found = await repository.findById(company.id.toString());
    expect(found?.logoKey).toBe('companies/x/logo-nova.png');
    expect(found?.name).toBe('Acme Ltda');
    // Quem salvou pode salvar de novo: a versão acompanha o save.
    first.deactivate();
    await repository.save(first);
  });

  it('CNPJ repetido vira CompanyAlreadyExistsError, no create e no save', async () => {
    const taken = Company.create({ name: 'Primeira', cnpj: uniqueCnpj() });
    const other = Company.create({ name: 'Outra', cnpj: uniqueCnpj() });
    await repository.create(taken);
    await repository.create(other);

    await expect(
      repository.create(Company.create({ name: 'Copia', cnpj: taken.cnpj })),
    ).rejects.toBeInstanceOf(CompanyAlreadyExistsError);

    const loaded = (await repository.findById(other.id.toString()))!;
    loaded.changeCnpj(taken.cnpj);
    await expect(repository.save(loaded)).rejects.toBeInstanceOf(
      CompanyAlreadyExistsError,
    );
  });

  // O InMemoryCompaniesRepository imita este comportamento.
  it('rejeita o save de uma empresa que não existe', async () => {
    const company = Company.create({ name: 'Acme Ltda', cnpj: uniqueCnpj() });

    await expect(repository.save(company)).rejects.toThrow();
    expect(await repository.findById(company.id.toString())).toBeNull();
  });

  it('grava os eventos do agregado no outbox e limpa o agregado', async () => {
    const company = CompanyWithEvent.make(uniqueCnpj());
    const id = company.id.toString();

    await repository.create(company);

    expect(await outboxMessages(id)).toEqual([
      {
        topic: 'companies.test-event',
        payload: { companyId: id, value: 'ok' },
        key: id,
      },
    ]);
    expect(company.domainEvents).toHaveLength(0);
  });

  it('não grava a empresa se a gravação no outbox falhar (mesma transação)', async () => {
    // O outbox recusa U+0000 no payload. A empresa é inserida antes do
    // outbox: ela só não fica no banco se as duas escritas forem uma
    // transação só.
    const company = CompanyWithEvent.make(uniqueCnpj(), 'inválido\u0000');
    const id = company.id.toString();

    await expect(repository.create(company)).rejects.toThrow();

    expect(await repository.findById(id)).toBeNull();
    expect(await outboxMessages(id)).toEqual([]);
    expect(company.domainEvents).toHaveLength(1);
  });

  it('não grava eventos se a empresa não puder ser gravada', async () => {
    const cnpj = uniqueCnpj();
    await repository.create(Company.create({ name: 'Primeira', cnpj }));
    const duplicate = CompanyWithEvent.make(cnpj);
    const id = duplicate.id.toString();

    await expect(repository.create(duplicate)).rejects.toThrow();

    expect(await outboxMessages(id)).toEqual([]);
    // Os eventos continuam no agregado, para uma nova tentativa.
    expect(duplicate.domainEvents).toHaveLength(1);
  });
});
