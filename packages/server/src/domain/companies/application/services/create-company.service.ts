import { type Either, left, right } from '../../../../core/either';
import { Company } from '../../enterprise/entities/company';
import { Cnpj } from '../../enterprise/entities/value-objects/cnpj';
import type { InvalidCnpjError } from '../../enterprise/errors/invalid-cnpj-error';
import type { CompaniesRepository } from '../repositories/companies-repository';
import { CompanyAlreadyExistsError } from './errors/company-already-exists-error';
import {
  InvalidCompanyNameError,
  isValidCompanyName,
} from './errors/invalid-company-name-error';

export interface CreateCompanyRequest {
  name: string;
  cnpj: string;
}

export type CreateCompanyResponse = Either<
  InvalidCnpjError | InvalidCompanyNameError | CompanyAlreadyExistsError,
  { company: Company }
>;

// A empresa nasce ativa e sem logo (a logo é enviada depois).
export class CreateCompanyService {
  constructor(private readonly companiesRepository: CompaniesRepository) {}

  async execute({
    name,
    cnpj: rawCnpj,
  }: CreateCompanyRequest): Promise<CreateCompanyResponse> {
    if (!isValidCompanyName(name)) {
      return left(new InvalidCompanyNameError());
    }

    const cnpj = Cnpj.create(rawCnpj);
    if (cnpj.isLeft()) {
      return left(cnpj.value);
    }

    if (await this.companiesRepository.findByCnpj(cnpj.value.value)) {
      return left(new CompanyAlreadyExistsError(cnpj.value.formatted));
    }

    const company = Company.create({ name, cnpj: cnpj.value });
    try {
      await this.companiesRepository.create(company);
    } catch (error) {
      // Outro cadastro do mesmo CNPJ ganhou a corrida (índice único).
      if (error instanceof CompanyAlreadyExistsError) {
        return left(error);
      }
      throw error;
    }

    return right({ company });
  }
}
