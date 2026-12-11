'use client';

import type { AuthUser } from '@rh/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { getSessionUser, signOut } from '../api/auth';
import { browser } from '../api/client';

export const SESSION_QUERY_KEY = ['session'] as const;

/**
 * O usuário logado (GET /auth/me). Sem sessão, o cliente da API manda para o
 * login. O server confere a sessão a cada requisição: o perfil de admin aqui
 * só decide o que mostrar.
 */
export function useSessionUser() {
  return useQuery<AuthUser>({
    queryKey: SESSION_QUERY_KEY,
    queryFn: ({ signal }) => getSessionUser(signal),
    staleTime: 5 * 60_000,
  });
}

/** Sai: encerra a sessão no server e recarrega no login, sem nada em cache. */
export function useSignOut(): () => Promise<void> {
  const queryClient = useQueryClient();
  return useCallback(async () => {
    try {
      await signOut();
    } finally {
      queryClient.clear();
      browser.assign('/login');
    }
  }, [queryClient]);
}
