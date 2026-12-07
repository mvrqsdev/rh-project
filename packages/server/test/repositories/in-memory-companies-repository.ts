import type { CompaniesRepository } from '../../src/domain/companies/application/repositories/companies-repository';
import type { Company } from '../../src/domain/companies/enterprise/entities/company';
import { InMemoryOutbox } from '../events/in-memory-outbox';

// Substituto do PrismaCompaniesRepository nos testes unitários dos services.
// Como o repositório real, grava os eventos do agregado no outbox ao salvar e
// depois limpa os eventos do agregado.
export class InMemoryCompaniesRepository implements CompaniesRepository {
  readonly items: Company[] = [];

  constructor(readonly outbox = new InMemoryOutbox()) {}

  findById(id: string): Promise<Company | null> {
    return Promise.resolve(
      this.items.find((item) => item.id.toString() === id) ?? null,
    );
  }

  create(company: Company): Promise<void> {
    this.items.push(company);
    this.commit(company);
    return Promise.resolve();
  }

  save(company: Company): Promise<void> {
    const index = this.items.findIndex((item) => item.id.equals(company.id));
    this.items[index] = company;
    this.commit(company);
    return Promise.resolve();
  }

  private commit(company: Company): void {
    this.outbox.add(company);
    company.clearEvents();
  }
}
