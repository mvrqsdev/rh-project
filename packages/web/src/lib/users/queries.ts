'use client';

import type { ListUsersQuery } from '@rh/contracts';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { listAllCompanies } from '../api/companies';
import { getUser, listUsers } from '../api/users';

/** Chaves do cache. Invalidar `USERS_KEY` atualiza listas e detalhes. */
export const USERS_KEY = ['users'] as const;
export const COMPANIES_KEY = ['companies'] as const;

export function useUsersList(query: ListUsersQuery) {
  return useQuery({
    queryKey: [...USERS_KEY, 'list', query],
    queryFn: ({ signal }) => listUsers(query, signal),
    // Trocando de página ou filtro, a tabela antiga fica até a nova chegar.
    placeholderData: keepPreviousData,
  });
}

export function useUser(id: string) {
  return useQuery({
    queryKey: [...USERS_KEY, 'detail', id],
    queryFn: ({ signal }) => getUser(id, signal),
    // O formulário de edição começa destes dados: buscar de novo ao voltar
    // para a aba não deve apagar o que o admin está digitando.
    refetchOnWindowFocus: false,
  });
}

/** Todas as empresas, para os filtros e a seleção de vínculos. */
export function useAllCompanies() {
  return useQuery({
    queryKey: [...COMPANIES_KEY, 'all'],
    queryFn: ({ signal }) => listAllCompanies(signal),
    // A logo é uma URL assinada que vale 1h: renova bem antes.
    staleTime: 10 * 60_000,
  });
}
