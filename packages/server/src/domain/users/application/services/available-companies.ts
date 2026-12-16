import type { CompaniesRepository } from '../../../companies/application/repositories/companies-repository';
import type { Company } from '../../../companies/enterprise/entities/company';
import type { User } from '../../enterprise/entities/user';

/**
 * As empresas em que o usuário pode trabalhar: vinculadas a ele e ativas,
 * em ordem de nome. Administrador não é exceção: ser admin dá acesso às
 * telas da TI, não aos dados do RH de todas as empresas.
 */
export async function availableCompanies(
  user: User,
  companiesRepository: CompaniesRepository,
): Promise<Company[]> {
  const ids = user.companyIds.map((id) => id.toString());
  if (ids.length === 0) return [];

  const companies = await companiesRepository.findManyByIds(ids);
  return companies
    .filter((company) => company.isActive)
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name, 'pt-BR') ||
        a.id.toString().localeCompare(b.id.toString()),
    );
}
