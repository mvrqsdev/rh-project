import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { refreshOnActiveCompanyError } from './active-company';
import { shouldRetry } from './retry';

export { shouldRetry };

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
