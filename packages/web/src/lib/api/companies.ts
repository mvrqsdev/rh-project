import {
  type CompanyDTO,
  companyListResponseSchema,
  MAX_COMPANIES_PER_PAGE,
} from '@rh/contracts';
import { apiFetch } from './client';

/**
 * Todas as empresas (GET /companies, página a página), em ordem de nome. Para
 * listas de seleção: o grupo tem poucas empresas.
 */
export async function listAllCompanies(
  signal?: AbortSignal,
): Promise<CompanyDTO[]> {
  const companies: CompanyDTO[] = [];
  for (let page = 1; ; page++) {
    const result = await apiFetch(
      `/companies?page=${page}&perPage=${MAX_COMPANIES_PER_PAGE}`,
      { schema: companyListResponseSchema, signal },
    );
    companies.push(...result.companies);
    if (result.companies.length === 0 || companies.length >= result.total) {
      return companies;
    }
  }
}
