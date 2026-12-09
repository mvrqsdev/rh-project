import { z } from 'zod';
import { fitsPasswordHash, MAX_PASSWORD_LENGTH } from './sign-in.contract.js';

/** Tamanho mínimo de uma senha nova (o mesmo do seed do admin). */
export const MIN_PASSWORD_LENGTH = 8;

/** Limite do token do link de reset. O do pacote tem 43 caracteres (256 bits em base64url). */
export const MAX_RESET_TOKEN_LENGTH = 512;

// POST /auth/forgot-password. A resposta é sempre 202, sem corpo, exista o
// e-mail ou não.
export const forgotPasswordRequestSchema = z.object({
  email: z.email(),
});

export type ForgotPasswordRequest = z.infer<typeof forgotPasswordRequestSchema>;

// POST /auth/reset-password: o token vem do `?token=` do link do e-mail.
// Responde 204, ou 400 para um link inválido, expirado ou já usado.
export const resetPasswordRequestSchema = z.object({
  token: z.string().min(1).max(MAX_RESET_TOKEN_LENGTH),
  password: z
    .string()
    .min(MIN_PASSWORD_LENGTH)
    .max(MAX_PASSWORD_LENGTH)
    .refine(fitsPasswordHash, 'A senha é longa demais.'),
});

export type ResetPasswordRequest = z.infer<typeof resetPasswordRequestSchema>;
