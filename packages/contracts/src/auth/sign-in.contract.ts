import { z } from 'zod';

/** Limite do hash de senha (scrypt do `@nestjs/authentication`): 4 KiB. */
export const MAX_PASSWORD_LENGTH = 4096;

// POST /auth/login
export const signInRequestSchema = z.object({
  email: z.email(),
  // No login, só presença e o limite do hash: as regras de senha forte valem
  // ao definir a senha, não ao entrar.
  password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
});

export type SignInRequest = z.infer<typeof signInRequestSchema>;
