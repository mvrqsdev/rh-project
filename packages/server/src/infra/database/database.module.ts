import { Module } from '@nestjs/common';
import { OutboxStorage } from '@nestjs/outbox';
import { fromPrisma, PostgresOutboxStore } from '@nestjs/outbox/postgres';
import { CompaniesRepository } from '../../domain/companies/application/repositories/companies-repository';
import { DocumentTemplatesRepository } from '../../domain/document-templates/application/repositories/document-templates-repository';
import { UsersRepository } from '../../domain/users/application/repositories/users-repository';
import { EnvModule } from '../env/env.module';
import { AggregateTransaction } from './prisma/aggregate-transaction';
import { PrismaService } from './prisma/prisma.service';
import { PrismaCompaniesRepository } from './prisma/repositories/prisma-companies-repository';
import { PrismaDocumentTemplatesRepository } from './prisma/repositories/prisma-document-templates-repository';
import { PrismaUsersRepository } from './prisma/repositories/prisma-users-repository';

@Module({
  imports: [EnvModule],
  providers: [
    PrismaService,
    // Store do outbox no mesmo PostgreSQL, pelo cliente do Prisma: as
    // mensagens são gravadas na transação do agregado (schema `nest_outbox`).
    // Fora de produção, o store aplica as migrations dele ao subir.
    {
      provide: PostgresOutboxStore,
      inject: [PrismaService, OutboxStorage],
      useFactory: (prisma: PrismaService, storage: OutboxStorage) =>
        new PostgresOutboxStore({ executor: fromPrisma(prisma) }, storage),
    },
    AggregateTransaction,
    // Repositórios: a implementação Prisma é o provider, e a classe abstrata
    // do `application` aponta para ela (`useExisting`, mesma instância). Com
    // `useClass`, a regra `injectable-should-be-provided` do ESLint não
    // enxerga a implementação e acusa erro.
    PrismaCompaniesRepository,
    { provide: CompaniesRepository, useExisting: PrismaCompaniesRepository },
    PrismaUsersRepository,
    { provide: UsersRepository, useExisting: PrismaUsersRepository },
    PrismaDocumentTemplatesRepository,
    {
      provide: DocumentTemplatesRepository,
      useExisting: PrismaDocumentTemplatesRepository,
    },
  ],
  exports: [
    PrismaService,
    CompaniesRepository,
    UsersRepository,
    DocumentTemplatesRepository,
  ],
})
export class DatabaseModule {}
