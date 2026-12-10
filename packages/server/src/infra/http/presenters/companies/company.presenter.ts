import type { CompanyDTO } from '@rh/contracts';
import type { Company } from '../../../../domain/companies/enterprise/entities/company';

// A empresa nas respostas (contrato `companySchema`). A URL da logo é
// assinada antes, pelo `CompanyLogoUrls`: o presenter só monta o objeto.
export class CompanyPresenter {
  static toHTTP(company: Company, logoUrl: string | null): CompanyDTO {
    return {
      id: company.id.toString(),
      name: company.name,
      cnpj: company.cnpj.value,
      logoUrl,
      isActive: company.isActive,
      createdAt: company.createdAt.toISOString(),
      updatedAt: company.updatedAt?.toISOString() ?? null,
    };
  }
}
