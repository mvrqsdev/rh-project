'use client';

import type { ListCompaniesQuery } from '@rh/contracts';
import {
  keepPreviousData,
  type QueryClient,
  useQuery,
} from '@tanstack/react-query';
import { getCompany, listAllCompanies, listCompanies } from '../api/companies';
import { SESSION_QUERY_KEY } from '../auth/session';
import { USERS_KEY } from '../users/queries';

/** Chave do cache. Invalidar `COMPANIES_KEY` atualiza listas e detalhes. */
export const COMPANIES_KEY = ['companies'] as const;

// A logo é uma URL assinada que vale 1h: as consultas renovam bem antes.
const LOGO_URL_STALE_TIME = 10 * 60_000;

export function useCompaniesList(query: ListCompaniesQuery) {
  return useQuery({
    queryKey: [...COMPANIES_KEY, 'list', query],
    queryFn: ({ signal }) => listCompanies(query, signal),
    // Trocando de página ou filtro, a tabela antiga fica até a nova chegar.
    placeholderData: keepPreviousData,
    staleTime: LOGO_URL_STALE_TIME,
  });
}

export function useCompany(id: string) {
  return useQuery({
    queryKey: [...COMPANIES_KEY, 'detail', id],
    queryFn: ({ signal }) => getCompany(id, signal),
    // O formulário de edição começa destes dados: buscar de novo ao voltar
    // para a aba não deve apagar o que o admin está digitando.
    refetchOnWindowFocus: false,
    staleTime: LOGO_URL_STALE_TIME,
  });
}

/**
 * Depois de mudar uma empresa (nome, CNPJ, logo ou status), marca como velho
 * o que a mostra: as consultas de empresas, os usuários (com as empresas
 * vinculadas) e a sessão (as empresas ativas do usuário logado).
 * `refetchType: 'none'` não busca as empresas agora: use ao sair da página,
 * para o formulário na tela não recarregar no meio da navegação.
 */
export async function invalidateCompanies(
  queryClient: QueryClient,
  { refetchType = 'active' }: { refetchType?: 'active' | 'none' } = {},
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: COMPANIES_KEY, refetchType }),
    queryClient.invalidateQueries({ queryKey: USERS_KEY, refetchType }),
    queryClient.invalidateQueries({ queryKey: SESSION_QUERY_KEY }),
  ]);
}

/** Todas as empresas, para os filtros e a seleção de vínculos. */
export function useAllCompanies() {
  return useQuery({
    queryKey: [...COMPANIES_KEY, 'all'],
    queryFn: ({ signal }) => listAllCompanies(signal),
    staleTime: LOGO_URL_STALE_TIME,
  });
}
