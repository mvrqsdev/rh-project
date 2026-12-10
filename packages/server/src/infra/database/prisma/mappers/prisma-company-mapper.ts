import { UniqueEntityID } from '../../../../core/entities/unique-entity-id';
import { Company } from '../../../../domain/companies/enterprise/entities/company';
import type { Prisma, Company as PrismaCompany } from '../generated/client';

// Converte entre a entidade de domínio e o modelo do Prisma. Só a infra
// importa os tipos gerados pelo Prisma: o domínio nunca os conhece.
export class PrismaCompanyMapper {
  static toDomain(raw: PrismaCompany): Company {
    return Company.create(
      {
        name: raw.name,
        cnpj: raw.cnpj,
        createdAt: raw.createdAt,
        updatedAt: raw.updatedAt,
      },
      new UniqueEntityID(raw.id),
    );
  }

  static toPrisma(company: Company): Prisma.CompanyUncheckedCreateInput {
    return {
      id: company.id.toString(),
      name: company.name,
      cnpj: company.cnpj,
      createdAt: company.createdAt,
      updatedAt: company.updatedAt,
    };
  }
}
