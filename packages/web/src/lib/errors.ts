import { ApiError } from './api/client';

/** A mensagem para mostrar de um erro qualquer de uma chamada. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return 'Algo deu errado. Tente de novo.';
}
