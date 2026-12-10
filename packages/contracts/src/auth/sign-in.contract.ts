import { z } from 'zod';

/**
 * Limite do hash de senha (scrypt do `@nestjs/authentication`): 4096 bytes
 * em UTF-8, depois da normalização NFKC. Em caracteres, só vale para texto
 * ASCII: confira com `fitsPasswordHash` ao definir uma senha.
 */
export const MAX_PASSWORD_LENGTH = 4096;

/**
 * A expressão de e-mail do `z.email()`. O DTO do server valida com ela
 * (`@Matches`), e não com o `@IsEmail()` do class-validator, que aceita
 * endereços que o Zod recusa (`joão@empresa.com.br`).
 */
export const EMAIL_PATTERN: RegExp = z.regexes.email;

/** Se a senha cabe no hash: até `MAX_PASSWORD_LENGTH` bytes em UTF-8, depois do NFKC. */
export function fitsPasswordHash(password: string): boolean {
  return (
    password.length <= MAX_PASSWORD_LENGTH &&
    new TextEncoder().encode(password.normalize('NFKC')).length <=
      MAX_PASSWORD_LENGTH
  );
}

// POST /auth/login
export const signInRequestSchema = z.object({
  email: z.email(),
  // No login, só presença e o limite do hash: as regras de senha forte valem
  // ao definir a senha, não ao entrar.
  password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
});

export type SignInRequest = z.infer<typeof signInRequestSchema>;
