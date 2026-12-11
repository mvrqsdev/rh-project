import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './api/client';

/** Tenta de novo só falhas de rede e do server (até 2 vezes); 4xx não muda repetindo. */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
    return false;
  }
  return failureCount < 2;
}

export function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: shouldRetry,
        // Volta à aba: dados de até 30s atrás ainda valem.
        staleTime: 30_000,
      },
      mutations: { retry: false },
    },
  });
}
