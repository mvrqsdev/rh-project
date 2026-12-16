import { z } from 'zod';

// Empresa ativa do usuário logado (#25): em qual empresa ele está
// trabalhando. O server guarda a escolha num cookie httpOnly do navegador e
// confere vínculo e status a cada requisição do RH.

// Uma empresa do seletor: vinculada ao usuário e ativa. `logoUrl` é uma URL
// assinada que expira em 1h, como na listagem de empresas.
export const myCompanySchema = z.object({
  id: z.uuid(),
  name: z.string(),
  logoUrl: z.url().nullable(),
});

export type MyCompany = z.infer<typeof myCompanySchema>;

// Resposta do GET /me/companies e do PUT /me/active-company. `companies` em
// ordem de nome; `activeCompanyId` é uma delas, ou `null` quando não há
// nenhuma (o seletor não aparece).
export const myCompaniesResponseSchema = z.object({
  companies: z.array(myCompanySchema),
  activeCompanyId: z.uuid().nullable(),
});

export type MyCompaniesResponse = z.infer<typeof myCompaniesResponseSchema>;

// PUT /me/active-company
export const switchActiveCompanyRequestSchema = z.object({
  companyId: z.uuid(),
});

export type SwitchActiveCompanyRequest = z.infer<
  typeof switchActiveCompanyRequestSchema
>;

/**
 * O `code` do 403 das rotas do RH quando a empresa ativa não está mais
 * disponível (sem seleção, desvinculada ou desativada). O web busca de novo
 * o GET /me/companies, que cai na próxima empresa disponível.
 */
export const ACTIVE_COMPANY_UNAVAILABLE = 'ACTIVE_COMPANY_UNAVAILABLE';

export const activeCompanyUnavailableErrorSchema = z.object({
  statusCode: z.literal(403),
  code: z.literal(ACTIVE_COMPANY_UNAVAILABLE),
  message: z.string(),
});

export type ActiveCompanyUnavailableError = z.infer<
  typeof activeCompanyUnavailableErrorSchema
>;
