import type { AuthUser, CompanyDTO, UserDTO } from '@rh/contracts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { SESSION_QUERY_KEY } from '@/lib/auth/session';

export interface RenderOptions {
  /** O usuário logado, já no cache (como a AppShell deixa). */
  session?: AuthUser;
}

/** Renderiza com um QueryClient novo, sem retry (os erros aparecem na hora). */
export function renderWithClient(
  ui: ReactElement,
  { session }: RenderOptions = {},
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  if (session) client.setQueryData(SESSION_QUERY_KEY, session);
  // Como wrapper, o provider continua num `rerender`.
  const result = render(ui, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  return { client, ...result };
}

/** Uma resposta JSON da API. */
export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

let sequence = 0;

/** Um UUID válido e previsível para os testes. */
export function uuid(): string {
  sequence++;
  return `00000000-0000-4000-8000-${String(sequence).padStart(12, '0')}`;
}

export function makeAuthUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: uuid(),
    name: 'Ana Admin',
    email: 'ana@rh.test',
    isAdmin: true,
    companies: [],
    ...overrides,
  };
}

export function makeUser(overrides: Partial<UserDTO> = {}): UserDTO {
  return {
    id: uuid(),
    name: 'Bruno Lima',
    email: 'bruno@rh.test',
    isAdmin: false,
    status: 'active',
    companies: [],
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: null,
    ...overrides,
  };
}

export function makeCompany(overrides: Partial<CompanyDTO> = {}): CompanyDTO {
  return {
    id: uuid(),
    name: 'Mérya',
    cnpj: '11222333000181',
    logoUrl: null,
    isActive: true,
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: null,
    ...overrides,
  };
}
