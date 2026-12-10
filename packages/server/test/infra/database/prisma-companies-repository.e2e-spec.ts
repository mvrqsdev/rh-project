import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { UniqueEntityID } from '../../../src/core/entities/unique-entity-id';
import { CompaniesRepository } from '../../../src/domain/companies/application/repositories/companies-repository';
import { Company } from '../../../src/domain/companies/enterprise/entities/company';
import { AppModule } from '../../../src/infra/app.module';
import { PrismaService } from '../../../src/infra/database/prisma/prisma.service';

// Empresa que gera um evento, só para testar a gravação no outbox: a
// `Company` real ainda não gera eventos.
class CompanyWithEvent extends Company {
  static make(cnpj: string, payload = 'ok'): CompanyWithEvent {
    const company = new CompanyWithEvent(
      { name: 'Acme Ltda', cnpj, createdAt: new Date(), updatedAt: null },
      new UniqueEntityID(),
    );
    company.addDomainEvent({
      topic: 'companies.test-event',
      payload: { companyId: company.id.toString(), value: payload },
    });
    return company;
  }
}

// CNPJ único por teste: os arquivos e2e dividem o mesmo banco.
let sequence = 0;
function uniqueCnpj(): string {
  sequence += 1;
  return `${Date.now()}${sequence}`.slice(-14).padStart(14, '0');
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
    expect(found?.cnpj).toBe(company.cnpj);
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
