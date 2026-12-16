import type { z } from 'zod';

// O web fala com a API pelo próprio endereço: `/api/*` é repassado ao server
// pelo rewrite do `next.config.ts`. Assim o cookie de sessão (`__Host-sid`)
// fica no domínio do web, onde o `proxy.ts` consegue vê-lo.
export const API_PREFIX = '/api';

const NETWORK_ERROR =
  'Não foi possível falar com o servidor. Confira sua conexão e tente de novo.';
const SERVER_ERROR = 'O servidor teve um problema. Tente de novo em instantes.';
const TOO_MANY_REQUESTS =
  'Muitas tentativas seguidas. Aguarde um minuto e tente de novo.';

/** Erro de uma chamada à API. `status` 0: o server nem respondeu. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface ApiRequest<T> {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /**
   * Vai como JSON. Um `FormData` (upload de arquivo) vai como multipart, e o
   * navegador monta o content-type com o boundary.
   */
  body?: unknown;
  /** Valida a resposta. Sem schema, o corpo é ignorado. */
  schema?: z.ZodType<T>;
  signal?: AbortSignal;
  /**
   * O que fazer com um 401. `expire` (padrão): a sessão caiu, então limpa o
   * cookie e manda para o login. `throw`: só lança o erro (o login, onde 401
   * é senha errada).
   */
  onUnauthorized?: 'expire' | 'throw';
}

/** Navegação de página inteira; um objeto para os testes trocarem. */
export const browser = {
  assign(url: string): void {
    window.location.assign(url);
  },
};

let expiring = false;

/**
 * A sessão caiu (expirou, foi encerrada ou o usuário foi desativado): apaga o
 * cookie pelo logout e vai para o login, voltando depois para esta página.
 * Sem o logout, o `proxy.ts` ainda veria o cookie e devolveria o login para
 * cá; o `expired=1` faz o proxy abrir o login mesmo assim, para o caso de o
 * logout falhar (sem isso, login e início se mandariam um para o outro em
 * loop). Várias chamadas com 401 ao mesmo tempo navegam uma vez só.
 */
export async function expireSession(): Promise<void> {
  if (expiring) return;
  expiring = true;

  const next = `${window.location.pathname}${window.location.search}`;
  try {
    await fetch(`${API_PREFIX}/auth/logout`, { method: 'POST' });
  } catch {
    // Sem resposta do server: o login mostra o erro na próxima tentativa.
  }
  browser.assign(`/login?expired=1&next=${encodeURIComponent(next)}`);
}

/** Só para os testes: permite expirar a sessão de novo. */
export function resetSessionExpiry(): void {
  expiring = false;
}

async function errorMessage(response: Response): Promise<string> {
  if (response.status === 429) return TOO_MANY_REQUESTS;
  if (response.status >= 500) return SERVER_ERROR;

  // Erros do Nest: `{ statusCode, message, error }`. A validação do DTO manda
  // `message` como lista.
  try {
    const body: unknown = await response.json();
    if (body && typeof body === 'object' && 'message' in body) {
      const { message } = body;
      if (typeof message === 'string' && message) return message;
      if (Array.isArray(message) && typeof message[0] === 'string') {
        return message[0];
      }
    }
  } catch {
    // Corpo vazio ou fora do JSON: cai na mensagem genérica.
  }
  return `A requisição falhou (${response.status}).`;
}

/** Chama a API e valida a resposta com o schema do `@rh/contracts`. */
export async function apiFetch<T = void>(
  path: string,
  {
    method = 'GET',
    body,
    schema,
    signal,
    onUnauthorized = 'expire',
  }: ApiRequest<T> = {},
): Promise<T> {
  const json = body !== undefined && !(body instanceof FormData);
  let response: Response;
  try {
    response = await fetch(`${API_PREFIX}${path}`, {
      method,
      headers: json ? { 'content-type': 'application/json' } : undefined,
      body: json ? JSON.stringify(body) : (body as FormData | undefined),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(0, NETWORK_ERROR);
  }

  if (!response.ok) {
    const error = new ApiError(response.status, await errorMessage(response));
    if (response.status === 401 && onUnauthorized === 'expire') {
      await expireSession();
    }
    throw error;
  }

  if (!schema) return undefined as T;
  return schema.parse(await response.json());
}
