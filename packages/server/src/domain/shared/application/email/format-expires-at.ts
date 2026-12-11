const EXPIRES_AT_FORMAT = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  dateStyle: 'short',
  timeStyle: 'short',
});

/** Validade de um link no e-mail, no horário de Brasília: "09/12/2026, 15:30". */
export function formatExpiresAt(date: Date): string {
  return EXPIRES_AT_FORMAT.format(date);
}
