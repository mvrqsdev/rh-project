import { UniqueEntityID } from '../../../../core/entities/unique-entity-id';
import { Company } from '../../../../domain/companies/enterprise/entities/company';
import { Cnpj } from '../../../../domain/companies/enterprise/entities/value-objects/cnpj';
import type { Prisma, Company as PrismaCompany } from '../generated/client';

// Converte entre a entidade de domínio e o modelo do Prisma. Só a infra
// importa os tipos gerados pelo Prisma: o domínio nunca os conhece.
export class PrismaCompanyMapper {
  static toDomain(raw: PrismaCompany): Company {
    return Company.create(
      {
        name: raw.name,
        // Validado ao entrar: o banco só tem CNPJs que passaram pelo domínio.
        cnpj: Cnpj.fromTrusted(raw.cnpj),
        logoKey: raw.logoKey,
        isActive: raw.isActive,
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
      cnpj: company.cnpj.value,
      logoKey: company.logoKey,
      isActive: company.isActive,
      createdAt: company.createdAt,
      updatedAt: company.updatedAt,
    };
  }
}
