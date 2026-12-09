import type { User } from '../../enterprise/entities/user';

// Implementações: PrismaUsersRepository (infra) e InMemoryUsersRepository
// (test/repositories). `create` rejeita id ou e-mail repetido, e `save`
// rejeita um usuário que não existe.
export abstract class UsersRepository {
  abstract findById(id: string): Promise<User | null>;
  /** Procura pelo e-mail normalizado (`User.normalizeEmail`). */
  abstract findByEmail(email: string): Promise<User | null>;
  abstract create(user: User): Promise<void>;
  abstract save(user: User): Promise<void>;
}
