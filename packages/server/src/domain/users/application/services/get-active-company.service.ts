import { type Either, right } from '../../../../core/either';
import type { CompaniesRepository } from '../../../companies/application/repositories/companies-repository';
import type { Company } from '../../../companies/enterprise/entities/company';
import type { User } from '../../enterprise/entities/user';
import { availableCompanies } from './available-companies';

export interface GetActiveCompanyRequest {
  user: User;
  /** A empresa que o navegador tem selecionada (cookie), se tiver. */
  preferredCompanyId?: string;
}

export type GetActiveCompanyResponse = Either<
  never,
  {
    /** As empresas em que o usuário pode trabalhar, em ordem de nome. */
    companies: Company[];
    /** A empresa ativa, ou `null` sem empresa disponível. */
    activeCompany: Company | null;
  }
>;

// Resolve a empresa ativa: a selecionada no navegador, se ainda estiver
// disponível; senão a última usada (`lastCompanyId`); senão a primeira
// disponível, em ordem de nome; sem nenhuma, `null`. "Disponível" é
// vinculada ao usuário e ativa: uma empresa desvinculada ou desativada
// depois da escolha cai para a próxima da regra.
export class GetActiveCompanyService {
  constructor(private readonly companiesRepository: CompaniesRepository) {}

  async execute({
    user,
    preferredCompanyId,
  }: GetActiveCompanyRequest): Promise<GetActiveCompanyResponse> {
    const companies = await availableCompanies(user, this.companiesRepository);
    const find = (id: string | undefined) =>
      id === undefined
        ? undefined
        : companies.find((company) => company.id.toString() === id);

    const activeCompany =
      find(preferredCompanyId?.toLowerCase()) ??
      find(user.lastCompanyId?.toString()) ??
      companies[0] ??
      null;

    return right({ companies, activeCompany });
  }
}
