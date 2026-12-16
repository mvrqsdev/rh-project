// Um aviso para a próxima página mostrar (ex.: "Usuário cadastrado" depois de
// voltar para a lista). Fica em memória, endereçado ao caminho da página que
// deve mostrá-lo, e aparece uma vez: a página o consome depois de mostrar.
// A leitura não consome (é segura no render, que o StrictMode faz duas
// vezes), e o prazo evita que um aviso não lido apareça numa visita
// posterior.
const TTL_MS = 5_000;

export interface Flash {
  id: number;
  message: string;
  tone: 'success' | 'error';
}

let pending: (Flash & { path: string; at: number }) | null = null;
let sequence = 0;

/** Deixa um aviso para a página em `path` (ex.: `/empresas`). */
export function setFlash(
  path: string,
  message: string,
  tone: Flash['tone'] = 'success',
): void {
  sequence++;
  pending = { id: sequence, path, message, tone, at: Date.now() };
}

/** O aviso pendente para `path`, se ainda estiver no prazo. */
export function peekFlash(path: string): Flash | null {
  if (!pending || pending.path !== path) return null;
  if (Date.now() - pending.at > TTL_MS) return null;
  return { id: pending.id, message: pending.message, tone: pending.tone };
}

/** O aviso já foi mostrado: não aparece de novo. */
export function consumeFlash(id: number): void {
  if (pending?.id === id) pending = null;
}

/** Só para os testes. */
export function clearFlash(): void {
  pending = null;
}
