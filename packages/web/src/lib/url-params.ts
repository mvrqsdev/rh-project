/**
 * Um filtro da URL validado pelo schema do contrato. Inválido ou vazio, fica
 * de fora: a lista ignora o valor, em vez de mandar um 400 que a tela não
 * conseguiria limpar.
 */
export function param<T>(
  schema: { safeParse(value: unknown): { success: boolean; data?: T } },
  value: string | null,
): T | undefined {
  if (value === null || value.trim() === '') return undefined;
  const result = schema.safeParse(value.trim());
  return result.success ? result.data : undefined;
}
