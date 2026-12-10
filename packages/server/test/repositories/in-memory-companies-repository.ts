import type { CompaniesRepository } from '../../src/domain/companies/application/repositories/companies-repository';
import type { Company } from '../../src/domain/companies/enterprise/entities/company';
import { InMemoryOutbox } from '../events/in-memory-outbox';

// Substituto do PrismaCompaniesRepository nos testes unitários dos services.
// Como o repositório real, grava os eventos do agregado no outbox ao salvar e
// depois limpa os eventos do agregado. Também falha onde o banco falharia:
// `create` com id ou CNPJ repetido e `save` de uma empresa que não existe.
// Assim um teste unitário não passa num caso que quebra em produção.
export class InMemoryCompaniesRepository implements CompaniesRepository {
  readonly items: Company[] = [];

  constructor(readonly outbox = new InMemoryOutbox()) {}

  findById(id: string): Promise<Company | null> {
    return Promise.resolve(
      this.items.find((item) => item.id.toString() === id) ?? null,
    );
  }

  create(company: Company): Promise<void> {
    const duplicate = this.items.find(
      (item) => item.id.equals(company.id) || item.cnpj === company.cnpj,
    );
    if (duplicate) {
      return Promise.reject(
        new Error(
          `Empresa duplicada (id ${company.id.toString()} ou CNPJ ${company.cnpj}).`,
        ),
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

    this.items[index] = company;
    this.commit(company);
    return Promise.resolve();
  }

  private commit(company: Company): void {
    this.outbox.add(company);
    company.clearEvents();
  }
}
