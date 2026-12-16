// Um aviso para a próxima página mostrar (ex.: "Usuário cadastrado" depois de
// voltar para a lista). Fica em memória e vale por alguns segundos: a leitura
// não apaga o aviso, para ser segura no render (o StrictMode renderiza duas
// vezes), e o prazo evita que ele reapareça numa visita posterior.
const TTL_MS = 5_000;

export interface Flash {
  message: string;
  tone: 'success' | 'error';
}

let pending: (Flash & { at: number }) | null = null;

export function setFlash(
  message: string,
  tone: Flash['tone'] = 'success',
): void {
  pending = { message, tone, at: Date.now() };
}

/** O aviso pendente, se ainda estiver no prazo. */
export function peekFlash(): Flash | null {
  if (!pending || Date.now() - pending.at > TTL_MS) return null;
  return { message: pending.message, tone: pending.tone };
}

/** Só para os testes. */
export function clearFlash(): void {
  pending = null;
}
