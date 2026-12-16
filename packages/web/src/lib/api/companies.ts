import {
  type CompanyDTO,
  type CompanyListResponse,
  type CompanyRequest,
  companyListResponseSchema,
  companyResponseSchema,
  type ListCompaniesQuery,
  MAX_COMPANIES_PER_PAGE,
} from '@rh/contracts';
import { apiFetch } from './client';

// Rotas de /companies do server (só administradores). Veja "Empresas" no
// README do server.

/** GET /companies, paginada e filtrada por nome e status. */
export async function listCompanies(
  query: ListCompaniesQuery,
  signal?: AbortSignal,
): Promise<CompanyListResponse> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  const search = params.size > 0 ? `?${params}` : '';
  return apiFetch(`/companies${search}`, {
    schema: companyListResponseSchema,
    signal,
  });
}

/**
 * Todas as empresas (GET /companies, página a página), em ordem de nome. Para
 * listas de seleção: o grupo tem poucas empresas.
 */
export async function listAllCompanies(
  signal?: AbortSignal,
): Promise<CompanyDTO[]> {
  const companies: CompanyDTO[] = [];
  for (let page = 1; ; page++) {
    const result = await listCompanies(
      { page, perPage: MAX_COMPANIES_PER_PAGE },
      signal,
    );
    companies.push(...result.companies);
    if (result.companies.length === 0 || companies.length >= result.total) {
      return companies;
    }
  }
}

/** GET /companies/:id. 404 chega como `ApiError`. */
export async function getCompany(
  id: string,
  signal?: AbortSignal,
): Promise<CompanyDTO> {
  const { company } = await apiFetch(`/companies/${encodeURIComponent(id)}`, {
    schema: companyResponseSchema,
    signal,
  });
  return company;
}

/** POST /companies. A empresa nasce ativa e sem logo. */
export async function createCompany(body: CompanyRequest): Promise<CompanyDTO> {
  const { company } = await apiFetch('/companies', {
    method: 'POST',
    body,
    schema: companyResponseSchema,
  });
  return company;
}

/** PUT /companies/:id: nome e CNPJ. */
export async function updateCompany(
  id: string,
  body: CompanyRequest,
): Promise<CompanyDTO> {
  const { company } = await apiFetch(`/companies/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body,
    schema: companyResponseSchema,
  });
  return company;
}

/** PATCH /companies/:id/status. */
export async function changeCompanyStatus(
  id: string,
  isActive: boolean,
): Promise<CompanyDTO> {
  const { company } = await apiFetch(
    `/companies/${encodeURIComponent(id)}/status`,
    { method: 'PATCH', body: { isActive }, schema: companyResponseSchema },
  );
  return company;
}

/**
 * PUT /companies/:id/logo (multipart, campo `logo`). O server confere o tipo
 * pelo conteúdo e apaga a logo anterior.
 */
export async function uploadCompanyLogo(
  id: string,
  logo: File,
): Promise<CompanyDTO> {
  const body = new FormData();
  body.append('logo', logo);
  const { company } = await apiFetch(
    `/companies/${encodeURIComponent(id)}/logo`,
    { method: 'PUT', body, schema: companyResponseSchema },
  );
  return company;
}
