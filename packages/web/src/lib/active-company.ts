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
import { retryDelay, shouldRetry } from './retry';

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
    // Fica fresca por 30s (o padrão): voltando para a aba depois disso, busca
    // de novo e acompanha a troca feita em outra aba. Antes disso, quem
    // corrige é o 409 das rotas do RH.
    // A URL da logo vale 1h: renova antes, mesmo com a aba sempre em foco.
    refetchInterval: 20 * 60_000,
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
 * Busca de novo a empresa ativa. Junta-se a uma busca que já esteja em
 * andamento, em vez de começar outra para cada erro.
 */
function refreshMyCompanies(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries(
    { queryKey: MY_COMPANIES_KEY },
    { cancelRefetch: false },
  );
}

/**
 * Uma consulta do RH na empresa ativa. O `queryFn` recebe a empresa para
 * mandar no `apiFetch` (`activeCompanyId`). Sem empresa, não busca: a página
 * fica dentro do `CompanyScope`, que mostra o aviso.
 *
 * Num erro de empresa (403/409), busca de novo a empresa ativa e tenta mais
 * uma vez, sem mostrar o erro nesse meio-tempo. Se a empresa mudou, a chave
 * muda e a tela recarrega na nova; se é a mesma (o cookie foi corrigido), a
 * nova tentativa já funciona. Se falhar de novo, a tela mostra o erro.
 */
export function useCompanyQuery<T>(
  queryKey: readonly unknown[],
  queryFn: (context: { companyId: string; signal: AbortSignal }) => Promise<T>,
) {
  const queryClient = useQueryClient();
  const companyId = useActiveCompanyId() ?? null;
  return useQuery({
    queryKey: companyKey(companyId ?? 'none', ...queryKey),
    queryFn: companyId
      ? async ({ signal }) => {
          try {
            return await queryFn({ companyId, signal });
          } catch (error) {
            if (isActiveCompanyError(error)) {
              await refreshMyCompanies(queryClient);
            }
            throw error;
          }
        }
      : skipToken,
    retry: (failureCount, error) =>
      isActiveCompanyError(error)
        ? failureCount < 1
        : shouldRetry(failureCount, error),
    retryDelay: (failureCount, error) =>
      isActiveCompanyError(error) ? 0 : retryDelay(failureCount),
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
 * Para o `QueryClient`: num erro de empresa de qualquer consulta ou envio,
 * busca de novo as empresas. O server responde com a empresa que vale agora,
 * e a tela recarrega nela. Um envio recusado mostra o erro (nada foi gravado).
 */
export function refreshOnActiveCompanyError(
  queryClient: QueryClient,
  error: unknown,
): void {
  if (!isActiveCompanyError(error)) return;
  void refreshMyCompanies(queryClient);
}

/**
 * Troca a empresa ativa. Em qualquer erro, busca a lista de novo: num 403 a
 * empresa saiu da lista; sem resposta, a troca pode ter sido feita.
 */
export function useSwitchCompany() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (companyId: string) => switchActiveCompany(companyId),
    // Uma busca da lista que saiu antes da troca chegaria com a empresa
    // anterior e desfaria a troca na tela: cancela.
    onMutate: () => queryClient.cancelQueries({ queryKey: MY_COMPANIES_KEY }),
    onSuccess: async (data) => {
      await queryClient.cancelQueries({ queryKey: MY_COMPANIES_KEY });
      queryClient.setQueryData(MY_COMPANIES_KEY, data);
    },
    onError: () =>
      queryClient.invalidateQueries({ queryKey: MY_COMPANIES_KEY }),
  });
}

/** Seções que não pertencem a uma empresa: a administração (TI). */
const NOT_COMPANY_SCOPED = ['/empresas', '/usuarios'];

/**
 * Para onde ir quando a empresa ativa muda: numa página de um registro do RH
 * (`/colaboradores/123`), a listagem da seção (`/colaboradores`), porque o
 * registro é da empresa anterior. Vale também para um cadastro em andamento
 * (`/colaboradores/novo`): o rascunho era para a empresa anterior. Nas
 * demais páginas, fica (`null`).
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
