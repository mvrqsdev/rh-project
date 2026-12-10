import { z } from 'zod';
import { MIN_PASSWORD_LENGTH } from './password-reset.contract.js';
import { fitsPasswordHash, MAX_PASSWORD_LENGTH } from './sign-in.contract.js';

/** Limite do token do link de primeiro acesso. O do server tem 43 caracteres (256 bits em base64url). */
export const MAX_FIRST_ACCESS_TOKEN_LENGTH = 512;

// POST /auth/first-access: o token vem do `?token=` do link do e-mail. Define
// a senha, ativa o usuário e abre a sessão, como o login. Responde 200 com
// `{ user }` (`sessionResponseSchema`), ou 400 para um link inválido,
// expirado, já usado ou substituído por um reenvio. Dois envios do mesmo link ao mesmo tempo: um leva 204 e o outro,
// 409 (repetir dá 400, o link já foi usado).
export const firstAccessRequestSchema = z.object({
  token: z.string().min(1).max(MAX_FIRST_ACCESS_TOKEN_LENGTH),
  password: z
    .string()
    .min(MIN_PASSWORD_LENGTH)
    .max(MAX_PASSWORD_LENGTH)
    .refine(fitsPasswordHash, 'A senha é longa demais.'),
});

export type FirstAccessRequest = z.infer<typeof firstAccessRequestSchema>;
