import type { UsersRepository } from '../../src/domain/users/application/repositories/users-repository';
import { User } from '../../src/domain/users/enterprise/entities/user';
import { InMemoryOutbox } from '../events/in-memory-outbox';

// Substituto do PrismaUsersRepository nos testes unitários. Falha onde o
// banco falharia: `create` com id ou e-mail repetido e `save` de um usuário
// que não existe.
export class InMemoryUsersRepository implements UsersRepository {
  readonly items: User[] = [];

  constructor(readonly outbox = new InMemoryOutbox()) {}

  findById(id: string): Promise<User | null> {
    return Promise.resolve(
      this.items.find((item) => item.id.toString() === id) ?? null,
    );
  }

  findByEmail(email: string): Promise<User | null> {
    const normalized = User.normalizeEmail(email);

    return Promise.resolve(
      this.items.find((item) => item.email === normalized) ?? null,
    );
  }

  create(user: User): Promise<void> {
    const duplicate = this.items.find(
      (item) => item.id.equals(user.id) || item.email === user.email,
    );
    if (duplicate) {
      return Promise.reject(
        new Error(
          `Usuário duplicado (id ${user.id.toString()} ou e-mail ${user.email}).`,
        ),
      );
    }

    this.items.push(user);
    this.commit(user);
    return Promise.resolve();
  }

  save(user: User): Promise<void> {
    const index = this.items.findIndex((item) => item.id.equals(user.id));
    if (index === -1) {
      return Promise.reject(
        new Error(
          `Usuário ${user.id.toString()} não existe: grave com create() antes do save().`,
        ),
      );
    }

    this.items[index] = user;
    this.commit(user);
    return Promise.resolve();
  }

  private commit(user: User): void {
    this.outbox.add(user);
    user.clearEvents();
  }
}
