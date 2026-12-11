import {
  type AuthUser,
  type ForgotPasswordRequest,
  type ResetPasswordRequest,
  type SignInRequest,
  sessionResponseSchema,
} from '@rh/contracts';
import { apiFetch } from './client';

// Rotas de /auth do server. Veja "Autenticação" no README do server.

/** POST /auth/login. 401 (e-mail ou senha errados) chega como `ApiError`. */
export async function signIn(body: SignInRequest): Promise<AuthUser> {
  const { user } = await apiFetch('/auth/login', {
    method: 'POST',
    body,
    schema: sessionResponseSchema,
    onUnauthorized: 'throw',
  });
  return user;
}

/** POST /auth/logout. Sempre 204, também com a sessão já expirada. */
export async function signOut(): Promise<void> {
  await apiFetch('/auth/logout', { method: 'POST', onUnauthorized: 'throw' });
}

/** GET /auth/me. Sem sessão, o 401 manda para o login. */
export async function getSessionUser(signal?: AbortSignal): Promise<AuthUser> {
  const { user } = await apiFetch('/auth/me', {
    schema: sessionResponseSchema,
    signal,
  });
  return user;
}

/** POST /auth/forgot-password. Sempre 202, exista o e-mail ou não. */
export async function requestPasswordReset(
  body: ForgotPasswordRequest,
): Promise<void> {
  await apiFetch('/auth/forgot-password', { method: 'POST', body });
}

/** POST /auth/reset-password. 400: link inválido, expirado ou já usado. */
export async function resetPassword(body: ResetPasswordRequest): Promise<void> {
  await apiFetch('/auth/reset-password', { method: 'POST', body });
}
