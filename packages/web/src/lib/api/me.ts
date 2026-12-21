import {
  type MyCompaniesResponse,
  myCompaniesResponseSchema,
} from '@rh/contracts';
import { apiFetch } from './client';

// Rotas de /me do server: a empresa ativa do usuário logado. Veja "Empresa
// ativa e escopo por empresa" no README do server.

/**
 * GET /me/companies: as empresas do seletor e a ativa. Se a ativa deixou de
 * estar disponível, o server já cai na próxima.
 */
export async function getMyCompanies(
  signal?: AbortSignal,
): Promise<MyCompaniesResponse> {
  return apiFetch('/me/companies', {
    schema: myCompaniesResponseSchema,
    signal,
  });
}

/**
 * PUT /me/active-company. 403: a empresa não está mais disponível
 * (desvinculada ou desativada).
 */
export async function switchActiveCompany(
  companyId: string,
): Promise<MyCompaniesResponse> {
  return apiFetch('/me/active-company', {
    method: 'PUT',
    body: { companyId },
    schema: myCompaniesResponseSchema,
  });
}
