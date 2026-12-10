import { DomainError } from '../domain-error';

// O registro mudou desde que foi lido (outra requisição salvou antes). O
// repositório recusa o save em vez de sobrescrever a alteração da outra
// requisição. O controller responde 409: o cliente lê de novo e repete.
export class ConcurrentUpdateError extends DomainError {
  constructor(
    message = 'O registro foi alterado por outra operação. Tente de novo.',
  ) {
    super(message);
  }
}
