import type {
  Paginated,
  PaginationParams,
} from '../../../../core/repositories/pagination-params';
import type { Company } from '../../enterprise/entities/company';

export interface FindManyCompaniesParams extends PaginationParams {
  /** Parte do nome, sem diferenciar maiúsculas. */
  name?: string;
  isActive?: boolean;
}

// Classe abstrata (e não interface) para o Nest injetar pela própria classe.
// Implementações: PrismaCompaniesRepository (infra) e
// InMemoryCompaniesRepository (test/repositories).
//
// `create` e `save` gravam também os eventos de domínio do agregado no outbox,
// na mesma transação, e limpam os eventos depois do commit.
//
// - CNPJ de outra empresa (mesmo numa corrida entre dois cadastros): rejeitam
//   com `CompanyAlreadyExistsError`.
// - `save` de uma empresa alterada por outra requisição desde que foi lida:
//   rejeita com `ConcurrentUpdateError`, em vez de sobrescrever a alteração.
// - `save` de uma empresa que não existe: rejeita.
export abstract class CompaniesRepository {
  abstract findById(id: string): Promise<Company | null>;
  abstract findByCnpj(cnpj: string): Promise<Company | null>;
  /** As que existem, em qualquer ordem. Ids que não existem são ignorados. */
  abstract findManyByIds(ids: string[]): Promise<Company[]>;
  /** Ordenadas pelo nome. */
  abstract findMany(
    params: FindManyCompaniesParams,
  ): Promise<Paginated<Company>>;
  abstract create(company: Company): Promise<void>;
  abstract save(company: Company): Promise<void>;
}
