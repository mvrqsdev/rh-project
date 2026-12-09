// Base dos erros de domínio. Os services devolvem esses erros no `left` de um
// `Either` em vez de lançar; o controller converte cada um no status HTTP certo.
export abstract class DomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}
