import { ApiError } from './api/client';

/** Tenta de novo só falhas de rede e do server (até 2 vezes); 4xx não muda repetindo. */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
    return false;
  }
  return failureCount < 2;
}

/** A espera entre as tentativas, como a padrão do TanStack Query. */
export function retryDelay(failureCount: number): number {
  return Math.min(1000 * 2 ** failureCount, 30_000);
}
