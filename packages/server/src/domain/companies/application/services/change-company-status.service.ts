import { type Either, left, right } from '../../../../core/either';
import { ResourceNotFoundError } from '../../../../core/errors/errors/resource-not-found-error';
import type { Company } from '../../enterprise/entities/company';
import type { CompaniesRepository } from '../repositories/companies-repository';

export interface ChangeCompanyStatusRequest {
  companyId: string;
  isActive: boolean;
}

export type ChangeCompanyStatusResponse = Either<
  ResourceNotFoundError,
  { company: Company }
>;

// Ativa ou desativa. Empresa não é excluída: desativada, some do seletor de
// empresas e o RH não a acessa (#25), mas o histórico fica.
export class ChangeCompanyStatusService {
  constructor(private readonly companiesRepository: CompaniesRepository) {}

  async execute({
    companyId,
    isActive,
  }: ChangeCompanyStatusRequest): Promise<ChangeCompanyStatusResponse> {
    const company = await this.companiesRepository.findById(companyId);
    if (!company) {
      return left(new ResourceNotFoundError('Empresa não encontrada.'));
    }

    if (company.isActive !== isActive) {
      if (isActive) company.activate();
      else company.deactivate();
      await this.companiesRepository.save(company);
    }

    return right({ company });
  }
}
