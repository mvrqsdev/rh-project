import { Injectable } from '@nestjs/common';
import { ConcurrentUpdateError } from '../../../../core/errors/errors/concurrent-update-error';
import type { Paginated } from '../../../../core/repositories/pagination-params';
import {
  type FindManyUsersParams,
  UsersRepository,
} from '../../../../domain/users/application/repositories/users-repository';
import { UserAlreadyExistsError } from '../../../../domain/users/application/services/errors/user-already-exists-error';
import { User } from '../../../../domain/users/enterprise/entities/user';
import {
  AggregateTransaction,
  type PrismaTransaction,
} from '../aggregate-transaction';
import { Prisma } from '../generated/client';
import {
  PrismaUserMapper,
  type PrismaUserWithCompanies,
  USER_INCLUDE,
} from '../mappers/prisma-user-mapper';
import { PrismaService } from '../prisma.service';

// `users.id` e `companies.id` são UUID. As sessões guardam o id do usuário
// como texto, sem chave estrangeira, e os ids da URL vêm como texto: um id
// que não é UUID responde `null` (o SessionAuth encerra a sessão) em vez de
// um erro do Postgres.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class PrismaUsersRepository implements UsersRepository {
  /**
   * O `updatedAt` de cada usuário como foi lido (ou gravado). O `save` só
   * grava se a linha ainda tiver esse valor: duas requisições que leram a
   * mesma versão não sobrescrevem uma a outra (travamento otimista).
   */
  private readonly loadedVersions = new WeakMap<User, Date | null>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly aggregateTransaction: AggregateTransaction,
  ) {}

  async findById(id: string): Promise<User | null> {
    if (!UUID.test(id)) {
      return null;
    }

    const raw = await this.prisma.user.findUnique({
      where: { id },
      include: USER_INCLUDE,
    });

    return raw ? this.toDomain(raw) : null;
  }

  async findByEmail(email: string): Promise<User | null> {
    const raw = await this.prisma.user.findUnique({
      where: { email: User.normalizeEmail(email) },
      include: USER_INCLUDE,
    });

    return raw ? this.toDomain(raw) : null;
  }

  async findByFirstAccessTokenHash(hash: string): Promise<User | null> {
    const raw = await this.prisma.user.findUnique({
      where: { firstAccessTokenHash: hash },
      include: USER_INCLUDE,
    });

    return raw ? this.toDomain(raw) : null;
  }

  async findMany({
    page,
    perPage,
    search,
    status,
    companyId,
  }: FindManyUsersParams): Promise<Paginated<User>> {
    if (companyId !== undefined && !UUID.test(companyId)) {
      return { items: [], total: 0 };
    }

    // O Prisma não escapa os curingas do LIKE: "%" e "_" no texto buscado
    // casariam com qualquer coisa.
    const term = search && escapeLike(search);
    const where: Prisma.UserWhereInput = {
      ...(term && {
        OR: [
          { name: { contains: term, mode: 'insensitive' } },
          { email: { contains: term, mode: 'insensitive' } },
        ],
      }),
      ...(status && { status }),
      ...(companyId && { companies: { some: { companyId } } }),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        include: USER_INCLUDE,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * perPage,
        take: perPage,
      }),
      this.prisma.user.count({ where }),
    ]);

    return { items: rows.map((row) => this.toDomain(row)), total };
  }

  async create(user: User): Promise<void> {
    await this.writing(user, () =>
      this.aggregateTransaction.run(user, async (tx) => {
        await tx.user.create({
          data: {
            ...PrismaUserMapper.toPrisma(user),
            lastCompanyId: user.lastCompanyId?.toString() ?? null,
          },
        });
        // Usuário novo: todos os vínculos são novos no banco.
        await this.insertCompanies(tx, user, user.companyIds);
      }),
    );
    this.committed(user);
  }

  async saveLastCompany(user: User): Promise<void> {
    // Sem `updatedAt` e sem conferir a versão: veja o `UsersRepository`.
    await this.prisma.user.update({
      where: { id: user.id.toString() },
      data: { lastCompanyId: user.lastCompanyId?.toString() ?? null },
    });
  }

  async save(user: User): Promise<void> {
    const data = PrismaUserMapper.toPrisma(user);
    const loaded = this.loadedVersions.get(user);

    await this.writing(user, () =>
      this.aggregateTransaction.run(user, async (tx) => {
        if (loaded === undefined) {
          // Usuário que não veio deste repositório: grava sem conferir.
          await tx.user.update({ where: { id: data.id }, data });
        } else {
          const { count } = await tx.user.updateMany({
            where: { id: data.id, updatedAt: loaded },
            data,
          });
          if (count === 0) {
            // Lança dentro da transação: nada do save é gravado.
            const exists = await tx.user.count({ where: { id: data.id } });
            throw exists
              ? new ConcurrentUpdateError(
                  'O usuário foi alterado por outra operação. Tente de novo.',
                )
              : new Error(`Usuário ${data.id} não existe.`);
          }
        }

        // Só a diferença da `UserCompanyList`.
        const removed = user.companies.getRemovedItems().map(String);
        if (removed.length > 0) {
          await tx.userCompany.deleteMany({
            where: { userId: data.id, companyId: { in: removed } },
          });
        }
        await this.insertCompanies(tx, user, user.companies.getNewItems());
      }),
    );
    this.committed(user);
  }

  private async insertCompanies(
    tx: PrismaTransaction,
    user: User,
    companyIds: readonly { toString(): string }[],
  ): Promise<void> {
    if (companyIds.length === 0) {
      return;
    }

    const userId = user.id.toString();
    await tx.userCompany.createMany({
      data: companyIds.map((companyId) => ({
        userId,
        companyId: companyId.toString(),
      })),
      skipDuplicates: true,
    });
  }

  /** Depois do commit: a lista atual vira a base e a versão gravada, a lida. */
  private committed(user: User): void {
    user.companies.commit();
    this.loadedVersions.set(user, user.updatedAt);
  }

  private toDomain(raw: PrismaUserWithCompanies): User {
    const user = PrismaUserMapper.toDomain(raw);
    this.loadedVersions.set(user, raw.updatedAt);
    return user;
  }

  /** E-mail repetido (índice único, inclusive numa corrida) vira o erro de domínio. */
  private async writing(user: User, write: () => Promise<void>) {
    try {
      await write();
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002' &&
        // Sem adapter, o índice vem em `meta.target`; com o `@prisma/adapter-pg`,
        // em `meta.driverAdapterError.cause.constraint` (`users_email_key`).
        JSON.stringify(error.meta ?? {}).includes('email')
      ) {
        throw new UserAlreadyExistsError(user.email);
      }
      throw error;
    }
  }
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}
