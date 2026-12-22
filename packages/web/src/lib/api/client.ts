import { ACTIVE_COMPANY_HEADER } from '@rh/contracts';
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

/**
 * Erro de uma chamada à API. `status` 0: o server nem respondeu. `code`: o
 * código que o server manda em alguns erros, para o web reconhecer o caso
 * (ex.: `ACTIVE_COMPANY_UNAVAILABLE`); `null` nos demais.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code: string | null = null,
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
   * A empresa que a tela mostra, nas rotas do RH. Vai no cabeçalho
   * `X-Active-Company`: se o usuário trocou de empresa em outra aba, o server
   * responde 409 em vez de ler ou gravar na empresa errada.
   */
  activeCompanyId?: string;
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

/** O `ApiError` de uma resposta com erro. */
async function toApiError(response: Response): Promise<ApiError> {
  const { status } = response;
  if (status === 429) return new ApiError(status, TOO_MANY_REQUESTS);
  if (status >= 500) return new ApiError(status, SERVER_ERROR);

  // Erros do Nest: `{ statusCode, message, error }`, alguns com `code`. A
  // validação do DTO manda `message` como lista.
  let message = `A requisição falhou (${status}).`;
  let code: string | null = null;
  try {
    const body: unknown = await response.json();
    if (body && typeof body === 'object') {
      if ('message' in body) {
        const value = body.message;
        if (typeof value === 'string' && value) message = value;
        else if (Array.isArray(value) && typeof value[0] === 'string') {
          message = value[0];
        }
      }
      if ('code' in body && typeof body.code === 'string') code = body.code;
    }
  } catch {
    // Corpo vazio ou fora do JSON: fica a mensagem genérica.
  }
  return new ApiError(status, message, code);
}

/** Chama a API e valida a resposta com o schema do `@rh/contracts`. */
export async function apiFetch<T = void>(
  path: string,
  {
    method = 'GET',
    body,
    schema,
    signal,
    activeCompanyId,
    onUnauthorized = 'expire',
  }: ApiRequest<T> = {},
): Promise<T> {
  const json = body !== undefined && !(body instanceof FormData);
  const headers: Record<string, string> = {};
  if (json) headers['content-type'] = 'application/json';
  if (activeCompanyId) headers[ACTIVE_COMPANY_HEADER] = activeCompanyId;
  let response: Response;
  try {
    response = await fetch(`${API_PREFIX}${path}`, {
      method,
      headers: Object.keys(headers).length > 0 ? headers : undefined,
      body: json ? JSON.stringify(body) : (body as FormData | undefined),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(0, NETWORK_ERROR);
  }

  if (!response.ok) {
    const error = await toApiError(response);
    if (response.status === 401 && onUnauthorized === 'expire') {
      await expireSession();
    }
    throw error;
  }

  if (!schema) return undefined as T;
  return schema.parse(await response.json());
}
