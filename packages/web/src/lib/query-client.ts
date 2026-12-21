import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { refreshOnActiveCompanyError } from './active-company';
import { ApiError } from './api/client';

/** Tenta de novo só falhas de rede e do server (até 2 vezes); 4xx não muda repetindo. */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
    return false;
  }
  return failureCount < 2;
}

export function makeQueryClient(): QueryClient {
  // Qualquer consulta ou envio recusado porque a empresa da tela não vale
  // mais busca de novo a empresa ativa (veja `refreshOnActiveCompanyError`).
  const onError = (error: unknown) =>
    refreshOnActiveCompanyError(queryClient, error);
  const queryClient: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: {
        retry: shouldRetry,
        // Volta à aba: dados de até 30s atrás ainda valem.
        staleTime: 30_000,
      },
      mutations: { retry: false },
    },
  });
  return queryClient;
}
