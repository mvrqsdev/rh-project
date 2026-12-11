import { z } from 'zod';

// Uma empresa que o usuário logado pode acessar.
export const sessionCompanySchema = z.object({
  id: z.uuid(),
  name: z.string(),
});

export type SessionCompany = z.infer<typeof sessionCompanySchema>;

// O usuário logado, como o web o recebe. `companies`: as empresas ativas
// vinculadas a ele, em ordem de nome (vazio: o RH não tem com o que
// trabalhar e procura a TI).
export const authUserSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.email(),
  isAdmin: z.boolean(),
  companies: z.array(sessionCompanySchema),
});

export type AuthUser = z.infer<typeof authUserSchema>;

// Resposta do POST /auth/login e do GET /auth/me.
export const sessionResponseSchema = z.object({
  user: authUserSchema,
});

export type SessionResponse = z.infer<typeof sessionResponseSchema>;
