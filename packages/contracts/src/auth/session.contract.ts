import { z } from 'zod';

// O usuário logado, como o web o recebe.
export const authUserSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.email(),
  isAdmin: z.boolean(),
});

export type AuthUser = z.infer<typeof authUserSchema>;

// Resposta do POST /auth/login e do GET /auth/me.
export const sessionResponseSchema = z.object({
  user: authUserSchema,
});

export type SessionResponse = z.infer<typeof sessionResponseSchema>;
