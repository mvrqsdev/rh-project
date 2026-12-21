'use client';

import {
  ACTIVE_COMPANY_CHANGED,
  ACTIVE_COMPANY_UNAVAILABLE,
} from '@rh/contracts';
import {
  type QueryClient,
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { ApiError } from './api/client';
import { getMyCompanies, switchActiveCompany } from './api/me';
import { SESSION_QUERY_KEY } from './auth/session';

// A empresa ativa do usuário logado (#25). O server guarda a escolha num
// cookie e confere a cada requisição do RH; aqui fica o que a tela mostra.

/**
 * As empresas do seletor e a ativa (GET /me/companies). Fica sob a chave da
 * sessão: invalidar a sessão (ao mudar uma empresa ou os próprios vínculos)
 * busca de novo as empresas, e o logout limpa as duas.
 */
export const MY_COMPANIES_KEY = [...SESSION_QUERY_KEY, 'companies'] as const;

/** Prefixo das consultas do RH, que pertencem a uma empresa. */
export const COMPANY_SCOPE_KEY = ['company'] as const;

/**
 * A chave de uma consulta do RH: `['company', companyId, ...resto]`. Com a
 * empresa na chave, trocar de empresa já busca os dados da nova, e o cache de
 * uma empresa nunca aparece na outra.
 */
export function companyKey(
  companyId: string,
  ...rest: readonly unknown[]
): readonly unknown[] {
  return [...COMPANY_SCOPE_KEY, companyId, ...rest];
}

export function useMyCompanies() {
  return useQuery({
    queryKey: MY_COMPANIES_KEY,
    queryFn: ({ signal }) => getMyCompanies(signal),
    // O padrão (30s, e de novo ao voltar para a aba) também acompanha a troca
    // feita em outra aba, e renova bem antes a URL da logo (vale 1h).
  });
}

/**
 * O id da empresa ativa. `undefined`: ainda carregando; `null`: o usuário
 * não tem empresa disponível.
 */
export function useActiveCompanyId(): string | null | undefined {
  return useMyCompanies().data?.activeCompanyId;
}

/**
 * Uma consulta do RH na empresa ativa. O `queryFn` recebe a empresa para
 * mandar no `apiFetch` (`activeCompanyId`). Sem empresa, não busca.
 */
export function useCompanyQuery<T>(
  queryKey: readonly unknown[],
  queryFn: (context: { companyId: string; signal: AbortSignal }) => Promise<T>,
) {
  const companyId = useActiveCompanyId() ?? null;
  return useQuery({
    queryKey: companyKey(companyId ?? 'none', ...queryKey),
    queryFn: companyId
      ? ({ signal }) => queryFn({ companyId, signal })
      : skipToken,
  });
}

/**
 * O server recusou porque a empresa da tela não vale mais: foi desativada ou
 * desvinculada (403), ou o usuário trocou de empresa em outra aba (409).
 */
export function isActiveCompanyError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.code === ACTIVE_COMPANY_UNAVAILABLE ||
      error.code === ACTIVE_COMPANY_CHANGED)
  );
}

/**
 * Para o `QueryClient`: num erro de empresa, busca de novo as empresas. O
 * server responde com a empresa que vale agora, a chave das consultas do RH
 * muda e a tela recarrega nela, sem tela de erro.
 */
export function refreshOnActiveCompanyError(
  queryClient: QueryClient,
  error: unknown,
): void {
  if (!isActiveCompanyError(error)) return;
  void queryClient.invalidateQueries({ queryKey: MY_COMPANIES_KEY });
}

/** Troca a empresa ativa. Um 403 (empresa que saiu da lista) busca a lista de novo. */
export function useSwitchCompany() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (companyId: string) => switchActiveCompany(companyId),
    onSuccess: (data) => {
      queryClient.setQueryData(MY_COMPANIES_KEY, data);
    },
    onError: async (error) => {
      if (error instanceof ApiError && error.status === 403) {
        await queryClient.invalidateQueries({ queryKey: MY_COMPANIES_KEY });
      }
    },
  });
}

/** Seções que não pertencem a uma empresa: a administração (TI). */
const NOT_COMPANY_SCOPED = ['/empresas', '/usuarios'];

/**
 * Para onde ir quando a empresa ativa muda: numa página de um registro do RH
 * (`/colaboradores/123`), a listagem da seção (`/colaboradores`), porque o
 * registro é da empresa anterior. Nas demais páginas, fica (`null`).
 */
export function listPathAfterCompanyChange(pathname: string): string | null {
  const [section, ...rest] = pathname.split('/').filter(Boolean);
  if (!section || rest.length === 0) return null;
  const sectionPath = `/${section}`;
  if (NOT_COMPANY_SCOPED.includes(sectionPath)) return null;
  return sectionPath;
}

/**
 * Acompanha a troca de empresa, feita aqui, em outra aba ou pelo server (a
 * empresa saiu da lista): apaga do cache os dados das outras empresas e, numa
 * página de registro, volta para a listagem.
 */
export function useFollowActiveCompany(): void {
  const activeCompanyId = useActiveCompanyId();
  const queryClient = useQueryClient();
  const router = useRouter();
  const previous = useRef(activeCompanyId);

  useEffect(() => {
    const before = previous.current;
    previous.current = activeCompanyId;
    // `undefined`: carregando. A primeira empresa que chega não é uma troca.
    if (before === undefined || activeCompanyId === undefined) return;
    if (before === activeCompanyId) return;

    queryClient.removeQueries({
      queryKey: COMPANY_SCOPE_KEY,
      predicate: (query) => query.queryKey[1] !== activeCompanyId,
    });
    const listPath = listPathAfterCompanyChange(window.location.pathname);
    if (listPath) router.replace(listPath);
  }, [activeCompanyId, queryClient, router]);
}
