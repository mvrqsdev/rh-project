import { type Either, left, right } from '../../../../core/either';
import { NotAllowedError } from '../../../../core/errors/errors/not-allowed-error';
import type { CompaniesRepository } from '../../../companies/application/repositories/companies-repository';
import type { Company } from '../../../companies/enterprise/entities/company';
import type { User } from '../../enterprise/entities/user';
import type { UsersRepository } from '../repositories/users-repository';
import { availableCompanies } from './available-companies';

export interface SwitchActiveCompanyRequest {
  user: User;
  companyId: string;
}

export type SwitchActiveCompanyResponse = Either<
  NotAllowedError,
  { company: Company; companies: Company[] }
>;

// Troca a empresa ativa pelo seletor. Só para uma empresa vinculada ao
// usuário e ativa; a escolhida passa a ser a última usada (o próximo login
// começa por ela).
export class SwitchActiveCompanyService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly companiesRepository: CompaniesRepository,
  ) {}

  async execute({
    user,
    companyId,
  }: SwitchActiveCompanyRequest): Promise<SwitchActiveCompanyResponse> {
    const companies = await availableCompanies(user, this.companiesRepository);
    const id = companyId.toLowerCase();
    const company = companies.find((item) => item.id.toString() === id);
    if (!company) {
      return left(
        new NotAllowedError(
          'Você não tem acesso a esta empresa, ou ela está desativada.',
        ),
      );
    }

    user.rememberCompany(company.id);
    await this.usersRepository.saveLastCompany(user);

    return right({ company, companies });
  }
}
