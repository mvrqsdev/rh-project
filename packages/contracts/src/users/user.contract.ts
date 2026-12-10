import { z } from 'zod';

/**
 * A expressão de UUID do `z.uuid()`. O DTO do server valida com ela
 * (`@Matches`), e não com o `@IsUUID()` do class-validator, para os dois
 * aceitarem e recusarem os mesmos ids.
 */
export const UUID_PATTERN: RegExp = z.regexes.uuid();

/** Tamanho máximo de um e-mail (RFC 5321). */
export const MAX_EMAIL_LENGTH = 254;

/** Tamanho máximo do nome do usuário. */
export const MAX_USER_NAME_LENGTH = 200;

/** Quantas empresas um usuário pode ter num envio. */
export const MAX_USER_COMPANIES = 500;

/** Paginação da listagem de usuários. */
export const MAX_USERS_PER_PAGE = 100;
export const MAX_USERS_PAGE = 10_000;

/**
 * - `pending`: cadastrado, ainda não definiu a senha (não entra).
 * - `active`: entra no sistema.
 * - `inactive`: desativado por um admin.
 */
export const USER_STATUSES = ['pending', 'active', 'inactive'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

// Nome com pelo menos um caractere que não é espaço. O server tira os
// espaços das pontas ao gravar.
const userName = z
  .string()
  .max(MAX_USER_NAME_LENGTH)
  .regex(/\S/, 'Informe o nome do usuário.');

// POST /users e PUT /users/:id. Só administradores. `companyIds`: as
// empresas que o usuário pode acessar (vínculo novo só com empresa ativa).
// O admin não tira o próprio `isAdmin` (403).
export const userRequestSchema = z.object({
  name: userName,
  email: z.email().max(MAX_EMAIL_LENGTH),
  isAdmin: z.boolean(),
  companyIds: z.array(z.uuid()).max(MAX_USER_COMPANIES),
});

export type UserRequest = z.infer<typeof userRequestSchema>;

// PATCH /users/:id/status. Desativar encerra as sessões do usuário. O admin
// não desativa a si mesmo (403).
export const changeUserStatusRequestSchema = z.object({
  isActive: z.boolean(),
});

export type ChangeUserStatusRequest = z.infer<
  typeof changeUserStatusRequestSchema
>;

// GET /users?page=1&perPage=20&search=maria&status=active&companyId=<uuid>.
// Ordenada pelo nome. `search` procura em parte do nome ou do e-mail.
export const listUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(MAX_USERS_PAGE).optional(),
  perPage: z.coerce.number().int().min(1).max(MAX_USERS_PER_PAGE).optional(),
  search: z.string().max(MAX_USER_NAME_LENGTH).optional(),
  status: z.enum(USER_STATUSES).optional(),
  companyId: z.uuid().optional(),
});

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;

// Uma empresa vinculada ao usuário. Pode estar desativada: o vínculo antigo
// continua.
export const userCompanySchema = z.object({
  id: z.uuid(),
  name: z.string(),
  isActive: z.boolean(),
});

export type UserCompanyDTO = z.infer<typeof userCompanySchema>;

// O usuário nas respostas. Nunca leva a senha nem o link de primeiro acesso.
// `companies` em ordem de nome.
export const userSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.email(),
  isAdmin: z.boolean(),
  status: z.enum(USER_STATUSES),
  companies: z.array(userCompanySchema),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime().nullable(),
});

export type UserDTO = z.infer<typeof userSchema>;

// POST, GET /:id, PUT /:id e PATCH /:id/status.
export const userResponseSchema = z.object({
  user: userSchema,
});

export type UserResponse = z.infer<typeof userResponseSchema>;

// GET /users
export const userListResponseSchema = z.object({
  users: z.array(userSchema),
  total: z.number().int().min(0),
  page: z.number().int().min(1),
  perPage: z.number().int().min(1),
});

export type UserListResponse = z.infer<typeof userListResponseSchema>;
