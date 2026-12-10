import { Injectable } from '@nestjs/common';
import { CompaniesRepository } from '../../../../domain/companies/application/repositories/companies-repository';
import type { Company } from '../../../../domain/companies/enterprise/entities/company';
import { AggregateTransaction } from '../aggregate-transaction';
import { PrismaCompanyMapper } from '../mappers/prisma-company-mapper';
import { PrismaService } from '../prisma.service';

@Injectable()
export class PrismaCompaniesRepository implements CompaniesRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly aggregateTransaction: AggregateTransaction,
  ) {}

  async findById(id: string): Promise<Company | null> {
    const raw = await this.prisma.company.findUnique({ where: { id } });

    return raw ? PrismaCompanyMapper.toDomain(raw) : null;
  }

  async create(company: Company): Promise<void> {
    await this.aggregateTransaction.run(company, (tx) =>
      tx.company.create({ data: PrismaCompanyMapper.toPrisma(company) }),
    );
  }

  async save(company: Company): Promise<void> {
    const data = PrismaCompanyMapper.toPrisma(company);

    await this.aggregateTransaction.run(company, (tx) =>
      tx.company.update({ where: { id: data.id }, data }),
    );
  }
}
