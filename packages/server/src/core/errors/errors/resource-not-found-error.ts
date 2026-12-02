import { DomainError } from '../domain-error';

export class ResourceNotFoundError extends DomainError {
  constructor(message = 'Recurso não encontrado.') {
    super(message);
  }
}
