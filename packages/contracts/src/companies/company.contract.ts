import { z } from 'zod';

/** Tamanho máximo do nome da empresa. */
export const MAX_COMPANY_NAME_LENGTH = 200;

/** `12.ABC.345/01DE-35` tem 18 caracteres: o CNPJ com máscara. */
export const MAX_CNPJ_LENGTH = 18;

/** Logo: PNG, JPG ou WebP, até 2 MB. O server confere o conteúdo do arquivo. */
export const MAX_COMPANY_LOGO_BYTES = 2 * 1024 * 1024;
export const COMPANY_LOGO_CONTENT_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

/** Paginação da listagem de empresas. */
export const MAX_COMPANIES_PER_PAGE = 100;
export const MAX_COMPANIES_PAGE = 10_000;

// Nome com pelo menos um caractere que não é espaço. O server tira os
// espaços das pontas ao gravar.
const companyName = z
  .string()
  .max(MAX_COMPANY_NAME_LENGTH)
  .regex(/\S/, 'Informe o nome da empresa.');

// CNPJ com ou sem máscara, numérico ou alfanumérico. Os dígitos
// verificadores são conferidos no server (400 com a mensagem).
const cnpj = z.string().min(1).max(MAX_CNPJ_LENGTH);

// POST /companies e PUT /companies/:id. Só administradores.
export const companyRequestSchema = z.object({
  name: companyName,
  cnpj,
});

export type CompanyRequest = z.infer<typeof companyRequestSchema>;

// PATCH /companies/:id/status
export const changeCompanyStatusRequestSchema = z.object({
  isActive: z.boolean(),
});

export type ChangeCompanyStatusRequest = z.infer<
  typeof changeCompanyStatusRequestSchema
>;

// GET /companies?page=1&perPage=20&name=acme&status=active. Ordenada pelo
// nome. Sem `status`, lista ativas e inativas.
export const listCompaniesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(MAX_COMPANIES_PAGE).optional(),
  perPage: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_COMPANIES_PER_PAGE)
    .optional(),
  name: z.string().max(MAX_COMPANY_NAME_LENGTH).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

export type ListCompaniesQuery = z.infer<typeof listCompaniesQuerySchema>;

// A empresa nas respostas. `cnpj` vem sem máscara (14 caracteres, em
// maiúsculas). `logoUrl` é uma URL assinada de leitura, que expira em 1h:
// não guarde, peça a empresa de novo.
export const companySchema = z.object({
  id: z.uuid(),
  name: z.string(),
  cnpj: z.string().length(14),
  logoUrl: z.url().nullable(),
  isActive: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime().nullable(),
});

export type CompanyDTO = z.infer<typeof companySchema>;

// POST, GET /:id, PUT /:id, PATCH /:id/status e PUT /:id/logo.
export const companyResponseSchema = z.object({
  company: companySchema,
});

export type CompanyResponse = z.infer<typeof companyResponseSchema>;

// GET /companies
export const companyListResponseSchema = z.object({
  companies: z.array(companySchema),
  total: z.number().int().min(0),
  page: z.number().int().min(1),
  perPage: z.number().int().min(1),
});

export type CompanyListResponse = z.infer<typeof companyListResponseSchema>;
