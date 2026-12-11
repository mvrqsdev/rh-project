import type { Paginated } from '../../src/core/repositories/pagination-params';
import type {
  CompaniesRepository,
  FindManyCompaniesParams,
} from '../../src/domain/companies/application/repositories/companies-repository';
import { CompanyAlreadyExistsError } from '../../src/domain/companies/application/services/errors/company-already-exists-error';
import type { Company } from '../../src/domain/companies/enterprise/entities/company';
import { InMemoryOutbox } from '../events/in-memory-outbox';

// Substituto do PrismaCompaniesRepository nos testes unitários dos services.
// Como o repositório real, grava os eventos do agregado no outbox ao salvar e
// depois limpa os eventos do agregado. Também falha onde o banco falharia:
// `create` com id repetido, CNPJ de outra empresa (`CompanyAlreadyExistsError`)
// e `save` de uma empresa que não existe.
// Assim um teste unitário não passa num caso que quebra em produção.
export class InMemoryCompaniesRepository implements CompaniesRepository {
  readonly items: Company[] = [];

  constructor(readonly outbox = new InMemoryOutbox()) {}

  findById(id: string): Promise<Company | null> {
    return Promise.resolve(
      this.items.find((item) => item.id.toString() === id) ?? null,
    );
  }

  findByCnpj(cnpj: string): Promise<Company | null> {
    return Promise.resolve(
      this.items.find((item) => item.cnpj.value === cnpj) ?? null,
    );
  }

  findManyByIds(ids: string[]): Promise<Company[]> {
    return Promise.resolve(
      this.items.filter((item) => ids.includes(item.id.toString())),
    );
  }

  findMany({
    page,
    perPage,
    name,
    isActive,
  }: FindManyCompaniesParams): Promise<Paginated<Company>> {
    const matching = this.items
      .filter(
        (item) =>
          (!name || item.name.toLowerCase().includes(name.toLowerCase())) &&
          (isActive === undefined || item.isActive === isActive),
      )
      .sort(
        (a, b) =>
          a.name.localeCompare(b.name, 'pt-BR') ||
          a.id.toString().localeCompare(b.id.toString()),
      );

    return Promise.resolve({
      items: matching.slice((page - 1) * perPage, page * perPage),
      total: matching.length,
    });
  }

  create(company: Company): Promise<void> {
    if (this.items.some((item) => item.id.equals(company.id))) {
      return Promise.reject(
        new Error(`Empresa ${company.id.toString()} já existe.`),
      );
    }
    if (this.cnpjTakenByAnother(company)) {
      return Promise.reject(
        new CompanyAlreadyExistsError(company.cnpj.formatted),
      );
    }

    this.items.push(company);
    this.commit(company);
    return Promise.resolve();
  }

  save(company: Company): Promise<void> {
    const index = this.items.findIndex((item) => item.id.equals(company.id));
    if (index === -1) {
      return Promise.reject(
        new Error(
          `Empresa ${company.id.toString()} não existe: grave com create() antes do save().`,
        ),
      );
    }

    if (this.cnpjTakenByAnother(company)) {
      return Promise.reject(
        new CompanyAlreadyExistsError(company.cnpj.formatted),
      );
    }

    this.items[index] = company;
    this.commit(company);
    return Promise.resolve();
  }

  private cnpjTakenByAnother(company: Company): boolean {
    return this.items.some(
      (item) =>
        !item.id.equals(company.id) && item.cnpj.value === company.cnpj.value,
    );
  }

  private commit(company: Company): void {
    this.outbox.add(company);
    company.clearEvents();
  }
}
