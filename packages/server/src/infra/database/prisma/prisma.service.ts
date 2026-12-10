import {
  Injectable,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { EnvService } from '../../env/env.service';
import { PrismaClient } from './generated/client';

// Cliente do Prisma 7, com o driver adapter do node-postgres. O `?schema=` do
// DATABASE_URL escolhe o schema, como no CLI do Prisma.
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor(env: EnvService) {
    const url = env.get('DATABASE_URL');
    const schema = new URL(url).searchParams.get('schema') ?? undefined;

    super({ adapter: new PrismaPg({ connectionString: url }, { schema }) });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
