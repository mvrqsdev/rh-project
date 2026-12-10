import { Injectable } from '@nestjs/common';
import { ConcurrentUpdateError } from '../../../../core/errors/errors/concurrent-update-error';
import type { Paginated } from '../../../../core/repositories/pagination-params';
import {
  CompaniesRepository,
  type FindManyCompaniesParams,
} from '../../../../domain/companies/application/repositories/companies-repository';
import { CompanyAlreadyExistsError } from '../../../../domain/companies/application/services/errors/company-already-exists-error';
import type { Company } from '../../../../domain/companies/enterprise/entities/company';
import { AggregateTransaction } from '../aggregate-transaction';
import { Prisma } from '../generated/client';
import { PrismaCompanyMapper } from '../mappers/prisma-company-mapper';
import { PrismaService } from '../prisma.service';

// `companies.id` é UUID: um id que não é UUID (vindo da URL) responde `null`
// em vez de um erro do Postgres.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class PrismaCompaniesRepository implements CompaniesRepository {
  /**
   * O `updatedAt` de cada empresa como foi lida (ou gravada). O `save` só
   * grava se a linha ainda tiver esse valor: duas requisições que leram a
   * mesma versão não sobrescrevem uma a outra (travamento otimista).
   */
  private readonly loadedVersions = new WeakMap<Company, Date | null>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly aggregateTransaction: AggregateTransaction,
  ) {}

  async findById(id: string): Promise<Company | null> {
    if (!UUID.test(id)) {
      return null;
    }

    const raw = await this.prisma.company.findUnique({ where: { id } });

    return raw ? this.toDomain(raw) : null;
  }

  async findByCnpj(cnpj: string): Promise<Company | null> {
    const raw = await this.prisma.company.findUnique({ where: { cnpj } });

    return raw ? this.toDomain(raw) : null;
  }

  async findManyByIds(ids: string[]): Promise<Company[]> {
    const valid = ids.filter((id) => UUID.test(id));
    if (valid.length === 0) {
      return [];
    }

    const rows = await this.prisma.company.findMany({
      where: { id: { in: valid } },
    });

    return rows.map((row) => this.toDomain(row));
  }

  async findMany({
    page,
    perPage,
    name,
    isActive,
  }: FindManyCompaniesParams): Promise<Paginated<Company>> {
    const where: Prisma.CompanyWhereInput = {
      // O Prisma não escapa os curingas do LIKE: "%" e "_" no nome buscado
      // casariam com qualquer coisa.
      ...(name && {
        name: { contains: escapeLike(name), mode: 'insensitive' },
      }),
      ...(isActive !== undefined && { isActive }),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.company.findMany({
        where,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * perPage,
        take: perPage,
      }),
      this.prisma.company.count({ where }),
    ]);

    return { items: rows.map((row) => this.toDomain(row)), total };
  }

  async create(company: Company): Promise<void> {
    await this.writing(company, () =>
      this.aggregateTransaction.run(company, (tx) =>
        tx.company.create({ data: PrismaCompanyMapper.toPrisma(company) }),
      ),
    );
    this.loadedVersions.set(company, company.updatedAt);
  }

  async save(company: Company): Promise<void> {
    const data = PrismaCompanyMapper.toPrisma(company);
    const loaded = this.loadedVersions.get(company);

    await this.writing(company, () =>
      this.aggregateTransaction.run(company, async (tx) => {
        if (loaded === undefined) {
          // Empresa que não veio deste repositório: grava sem conferir.
          await tx.company.update({ where: { id: data.id }, data });
          return;
        }

        const { count } = await tx.company.updateMany({
          where: { id: data.id, updatedAt: loaded },
          data,
        });
        if (count === 0) {
          // Lança dentro da transação: os eventos do agregado não são gravados.
          const exists = await tx.company.count({ where: { id: data.id } });
          throw exists
            ? new ConcurrentUpdateError(
                'A empresa foi alterada por outra operação. Tente de novo.',
              )
            : new Error(`Empresa ${data.id} não existe.`);
        }
      }),
    );
    this.loadedVersions.set(company, company.updatedAt);
  }

  private toDomain(raw: Parameters<typeof PrismaCompanyMapper.toDomain>[0]) {
    const company = PrismaCompanyMapper.toDomain(raw);
    this.loadedVersions.set(company, raw.updatedAt);
    return company;
  }

  /** CNPJ repetido (índice único, inclusive numa corrida) vira o erro de domínio. */
  private async writing(company: Company, write: () => Promise<void>) {
    try {
      await write();
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002' &&
        // Sem adapter, o índice vem em `meta.target`; com o `@prisma/adapter-pg`,
        // em `meta.driverAdapterError.cause.constraint` (`companies_cnpj_key`).
        JSON.stringify(error.meta ?? {}).includes('cnpj')
      ) {
        throw new CompanyAlreadyExistsError(company.cnpj.formatted);
      }
      throw error;
    }
  }
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}
