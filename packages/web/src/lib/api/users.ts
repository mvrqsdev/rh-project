import {
  type AuthUser,
  type FirstAccessRequest,
  type ListUsersQuery,
  sessionResponseSchema,
  type UserDTO,
  type UserListResponse,
  type UserRequest,
  userListResponseSchema,
  userResponseSchema,
} from '@rh/contracts';
import { apiFetch } from './client';

// Rotas de /users do server (só administradores) e o primeiro acesso. Veja
// "Rotas de usuários" no README do server.

/** GET /users, paginada e filtrada. */
export async function listUsers(
  query: ListUsersQuery,
  signal?: AbortSignal,
): Promise<UserListResponse> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  const search = params.size > 0 ? `?${params}` : '';
  return apiFetch(`/users${search}`, {
    schema: userListResponseSchema,
    signal,
  });
}

/** GET /users/:id. 404 chega como `ApiError`. */
export async function getUser(
  id: string,
  signal?: AbortSignal,
): Promise<UserDTO> {
  const { user } = await apiFetch(`/users/${encodeURIComponent(id)}`, {
    schema: userResponseSchema,
    signal,
  });
  return user;
}

/** POST /users. Cadastra pendente e manda o link de primeiro acesso. */
export async function createUser(body: UserRequest): Promise<UserDTO> {
  const { user } = await apiFetch('/users', {
    method: 'POST',
    body,
    schema: userResponseSchema,
  });
  return user;
}

/** PUT /users/:id. */
export async function updateUser(
  id: string,
  body: UserRequest,
): Promise<UserDTO> {
  const { user } = await apiFetch(`/users/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body,
    schema: userResponseSchema,
  });
  return user;
}

/** PATCH /users/:id/status. Desativar encerra as sessões do usuário. */
export async function changeUserStatus(
  id: string,
  isActive: boolean,
): Promise<UserDTO> {
  const { user } = await apiFetch(`/users/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: { isActive },
    schema: userResponseSchema,
  });
  return user;
}

/** POST /users/:id/resend-first-access. O link anterior deixa de valer. */
export async function resendFirstAccess(id: string): Promise<void> {
  await apiFetch(`/users/${encodeURIComponent(id)}/resend-first-access`, {
    method: 'POST',
  });
}

/**
 * POST /auth/first-access: define a senha com o token do link e já abre a
 * sessão. 400: link inválido, expirado, já usado ou substituído.
 */
export async function completeFirstAccess(
  body: FirstAccessRequest,
): Promise<AuthUser> {
  const { user } = await apiFetch('/auth/first-access', {
    method: 'POST',
    body,
    schema: sessionResponseSchema,
    onUnauthorized: 'throw',
  });
  return user;
}
