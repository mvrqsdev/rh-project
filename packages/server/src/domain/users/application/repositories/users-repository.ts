import type {
  Paginated,
  PaginationParams,
} from '../../../../core/repositories/pagination-params';
import type { User, UserStatus } from '../../enterprise/entities/user';

export interface FindManyUsersParams extends PaginationParams {
  /** Parte do nome ou do e-mail, sem diferenciar maiúsculas. */
  search?: string;
  status?: UserStatus;
  /** Só usuários vinculados a esta empresa. */
  companyId?: string;
}

// Implementações: PrismaUsersRepository (infra) e InMemoryUsersRepository
// (test/repositories).
//
// `create` e `save` gravam o usuário, os vínculos com empresas que mudaram
// (a `UserCompanyList`) e os eventos de domínio no outbox, numa transação, e
// limpam os eventos depois do commit.
//
// - E-mail de outro usuário (mesmo numa corrida entre dois cadastros):
//   rejeitam com `UserAlreadyExistsError`.
// - `create` com id repetido: rejeita.
// - `save` de um usuário alterado por outra requisição desde que foi lido:
//   rejeita com `ConcurrentUpdateError`, em vez de sobrescrever a alteração.
//   É o que impede o mesmo link de primeiro acesso de ser usado duas vezes ao
//   mesmo tempo.
// - `save` de um usuário que não existe: rejeita.
export abstract class UsersRepository {
  abstract findById(id: string): Promise<User | null>;
  /** Procura pelo e-mail normalizado (`User.normalizeEmail`). */
  abstract findByEmail(email: string): Promise<User | null>;
  /** O usuário com este link de primeiro acesso pendente (hash do token). */
  abstract findByFirstAccessTokenHash(hash: string): Promise<User | null>;
  /** Ordenados pelo nome. */
  abstract findMany(params: FindManyUsersParams): Promise<Paginated<User>>;
  abstract create(user: User): Promise<void>;
  abstract save(user: User): Promise<void>;
  /**
   * Grava só a última empresa usada (`user.lastCompanyId`): sem conferir
   * a versão e sem mudar o `updatedAt`. É uma preferência, e trocar de
   * empresa não pode dar conflito com a edição de um admin. O `save` não
   * a grava, para a edição de um admin não desfazer a troca.
   */
  abstract saveLastCompany(user: User): Promise<void>;
}
