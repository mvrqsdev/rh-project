import { Injectable } from '@nestjs/common';
import { UsersRepository } from '../../../../domain/users/application/repositories/users-repository';
import { User } from '../../../../domain/users/enterprise/entities/user';
import { AggregateTransaction } from '../aggregate-transaction';
import { PrismaUserMapper } from '../mappers/prisma-user-mapper';
import { PrismaService } from '../prisma.service';

// `users.id` é UUID. As sessões guardam o id do usuário como texto, sem
// chave estrangeira: um id que não é UUID responde `null` (o SessionAuth
// encerra a sessão) em vez de um erro do Postgres.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class PrismaUsersRepository implements UsersRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly aggregateTransaction: AggregateTransaction,
  ) {}

  async findById(id: string): Promise<User | null> {
    if (!UUID.test(id)) {
      return null;
    }

    const raw = await this.prisma.user.findUnique({ where: { id } });

    return raw ? PrismaUserMapper.toDomain(raw) : null;
  }

  async findByEmail(email: string): Promise<User | null> {
    const raw = await this.prisma.user.findUnique({
      where: { email: User.normalizeEmail(email) },
    });

    return raw ? PrismaUserMapper.toDomain(raw) : null;
  }

  async create(user: User): Promise<void> {
    await this.aggregateTransaction.run(user, (tx) =>
      tx.user.create({ data: PrismaUserMapper.toPrisma(user) }),
    );
  }

  async save(user: User): Promise<void> {
    const data = PrismaUserMapper.toPrisma(user);

    await this.aggregateTransaction.run(user, (tx) =>
      tx.user.update({ where: { id: data.id }, data }),
    );
  }
}
