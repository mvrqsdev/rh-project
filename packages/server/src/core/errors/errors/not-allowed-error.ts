import { DomainError } from '../domain-error';

export class NotAllowedError extends DomainError {
  constructor(message = 'Ação não permitida.') {
    super(message);
  }
}
