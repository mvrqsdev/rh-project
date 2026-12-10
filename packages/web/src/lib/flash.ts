// Um aviso para a próxima página mostrar uma vez (ex.: "Usuário cadastrado"
// depois de voltar para a lista). Fica em memória: some ao recarregar.
let pending: string | null = null;

export function setFlash(message: string): void {
  pending = message;
}

/** Devolve o aviso pendente e o apaga. */
export function takeFlash(): string | null {
  const message = pending;
  pending = null;
  return message;
}
