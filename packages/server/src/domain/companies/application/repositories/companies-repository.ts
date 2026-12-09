import type { Company } from '../../enterprise/entities/company';

// Classe abstrata (e não interface) para o Nest injetar pela própria classe.
// Implementações: PrismaCompaniesRepository (infra) e
// InMemoryCompaniesRepository (test/repositories).
//
// `create` e `save` gravam também os eventos de domínio do agregado no outbox,
// na mesma transação, e limpam os eventos depois do commit. `create` rejeita
// id ou CNPJ repetido, e `save` rejeita uma empresa que não existe.
export abstract class CompaniesRepository {
  abstract findById(id: string): Promise<Company | null>;
  abstract create(company: Company): Promise<void>;
  abstract save(company: Company): Promise<void>;
}
