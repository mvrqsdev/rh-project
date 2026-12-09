import { type Either, left, right } from '../../../../core/either';
import { ResourceNotFoundError } from '../../../../core/errors/errors/resource-not-found-error';
import type { Company } from '../../enterprise/entities/company';
import type { CompaniesRepository } from '../repositories/companies-repository';

export type GetCompanyResponse = Either<
  ResourceNotFoundError,
  { company: Company }
>;

export class GetCompanyService {
  constructor(private readonly companiesRepository: CompaniesRepository) {}

  async execute({
    companyId,
  }: {
    companyId: string;
  }): Promise<GetCompanyResponse> {
    const company = await this.companiesRepository.findById(companyId);

    return company
      ? right({ company })
      : left(new ResourceNotFoundError('Empresa não encontrada.'));
  }
}
