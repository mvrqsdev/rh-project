import { type HealthResponse, healthResponseSchema } from '@rh/contracts';

// GET /health da API, validado pelo mesmo contrato que o server usa para
// montar a resposta (`@rh/contracts`). Uma resposta fora do formato vira
// erro aqui, e não um `undefined` lá na tela.
export async function fetchHealth(
  apiUrl: string,
  init?: RequestInit,
): Promise<HealthResponse> {
  const response = await fetch(new URL('/health', apiUrl), init);
  if (!response.ok) {
    throw new Error(`GET /health respondeu ${response.status}.`);
  }

  return healthResponseSchema.parse(await response.json());
}
