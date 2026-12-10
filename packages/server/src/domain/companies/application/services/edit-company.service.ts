import { type Either, left, right } from '../../../../core/either';
import { ResourceNotFoundError } from '../../../../core/errors/errors/resource-not-found-error';
import type { Company } from '../../enterprise/entities/company';
import { Cnpj } from '../../enterprise/entities/value-objects/cnpj';
import type { InvalidCnpjError } from '../../enterprise/errors/invalid-cnpj-error';
import type { CompaniesRepository } from '../repositories/companies-repository';
import { CompanyAlreadyExistsError } from './errors/company-already-exists-error';
import {
  InvalidCompanyNameError,
  isValidCompanyName,
} from './errors/invalid-company-name-error';

export interface EditCompanyRequest {
  companyId: string;
  name: string;
  cnpj: string;
}

export type EditCompanyResponse = Either<
  | ResourceNotFoundError
  | InvalidCnpjError
  | InvalidCompanyNameError
  | CompanyAlreadyExistsError,
  { company: Company }
>;

export class EditCompanyService {
  constructor(private readonly companiesRepository: CompaniesRepository) {}

  async execute({
    companyId,
    name,
    cnpj: rawCnpj,
  }: EditCompanyRequest): Promise<EditCompanyResponse> {
    const company = await this.companiesRepository.findById(companyId);
    if (!company) {
      return left(new ResourceNotFoundError('Empresa não encontrada.'));
    }

    if (!isValidCompanyName(name)) {
      return left(new InvalidCompanyNameError());
    }

    const cnpj = Cnpj.create(rawCnpj);
    if (cnpj.isLeft()) {
      return left(cnpj.value);
    }

    if (!cnpj.value.equals(company.cnpj)) {
      const other = await this.companiesRepository.findByCnpj(cnpj.value.value);
      if (other && !other.id.equals(company.id)) {
        return left(new CompanyAlreadyExistsError(cnpj.value.formatted));
      }
      company.changeCnpj(cnpj.value);
    }
    if (name.trim() !== company.name) {
      company.rename(name);
    }

    try {
      await this.companiesRepository.save(company);
    } catch (error) {
      // Outra empresa pegou o CNPJ entre a busca e o save (índice único).
      if (error instanceof CompanyAlreadyExistsError) {
        return left(error);
      }
      throw error;
    }

    return right({ company });
  }
}
