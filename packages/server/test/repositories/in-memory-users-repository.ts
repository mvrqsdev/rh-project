import type { UniqueEntityID } from '../../src/core/entities/unique-entity-id';
import type { Paginated } from '../../src/core/repositories/pagination-params';
import type {
  FindManyUsersParams,
  UsersRepository,
} from '../../src/domain/users/application/repositories/users-repository';
import { UserAlreadyExistsError } from '../../src/domain/users/application/services/errors/user-already-exists-error';
import { User } from '../../src/domain/users/enterprise/entities/user';
import { InMemoryOutbox } from '../events/in-memory-outbox';

// Substituto do PrismaUsersRepository nos testes unitários. Como o
// repositório real, grava os eventos do agregado no outbox, depois limpa os
// eventos e faz `commit()` da lista de empresas. Falha onde o banco falharia:
// `create` com id repetido, e-mail de outro usuário (`UserAlreadyExistsError`)
// e `save` de um usuário que não existe.
//
// A última empresa usada fica à parte, como a coluna que só o
// `saveLastCompany` grava: o `save` não a muda.
export class InMemoryUsersRepository implements UsersRepository {
  readonly items: User[] = [];
  private readonly lastCompanies = new Map<string, UniqueEntityID | null>();

  constructor(readonly outbox = new InMemoryOutbox()) {}

  /** Como o Postgres (coluna uuid), aceita o id em maiúsculas. */
  findById(id: string): Promise<User | null> {
    const normalized = id.toLowerCase();

    return Promise.resolve(
      this.items.find((item) => item.id.toString() === normalized) ?? null,
    );
  }

  findByEmail(email: string): Promise<User | null> {
    const normalized = User.normalizeEmail(email);

    return Promise.resolve(
      this.items.find((item) => item.email === normalized) ?? null,
    );
  }

  findByFirstAccessTokenHash(hash: string): Promise<User | null> {
    return Promise.resolve(
      this.items.find((item) => item.firstAccessToken?.hash === hash) ?? null,
    );
  }

  findMany({
    page,
    perPage,
    search,
    status,
    companyId,
  }: FindManyUsersParams): Promise<Paginated<User>> {
    const term = search?.toLowerCase();
    const matching = this.items
      .filter(
        (item) =>
          (!term ||
            item.name.toLowerCase().includes(term) ||
            item.email.includes(term)) &&
          (!status || item.status === status) &&
          (!companyId ||
            item.companyIds.some((id) => id.toString() === companyId)),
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

  create(user: User): Promise<void> {
    if (this.items.some((item) => item.id.equals(user.id))) {
      return Promise.reject(
        new Error(`Usuário ${user.id.toString()} já existe.`),
      );
    }
    if (this.emailTakenByAnother(user)) {
      return Promise.reject(new UserAlreadyExistsError(user.email));
    }

    this.items.push(user);
    this.lastCompanies.set(user.id.toString(), user.lastCompanyId);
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
    if (this.emailTakenByAnother(user)) {
      return Promise.reject(new UserAlreadyExistsError(user.email));
    }

    this.items[index] = user;
    // Como o Prisma: o save não grava a última empresa usada.
    user.rememberCompany(this.lastCompanies.get(user.id.toString()) ?? null);
    this.commit(user);
    return Promise.resolve();
  }

  /** O que o `saveLastCompany` gravou por último (ou o `create`). */
  storedLastCompany(userId: string): UniqueEntityID | null {
    return this.lastCompanies.get(userId) ?? null;
  }

  saveLastCompany(user: User): Promise<void> {
    const stored = this.items.find((item) => item.id.equals(user.id));
    if (!stored) {
      return Promise.reject(
        new Error(`Usuário ${user.id.toString()} não existe.`),
      );
    }
    this.lastCompanies.set(user.id.toString(), user.lastCompanyId);
    stored.rememberCompany(user.lastCompanyId);
    return Promise.resolve();
  }

  private emailTakenByAnother(user: User): boolean {
    return this.items.some(
      (item) => !item.id.equals(user.id) && item.email === user.email,
    );
  }

  private commit(user: User): void {
    this.outbox.add(user);
    user.clearEvents();
    user.companies.commit();
  }
}
