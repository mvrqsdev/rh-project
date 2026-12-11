import { DomainError } from '../../../../../core/errors/domain-error';

// Reenvio do primeiro acesso para quem já definiu a senha ou está inativo (o
// controller responde 409).
export class FirstAccessNotPendingError extends DomainError {
  constructor(message = 'Este usuário já fez o primeiro acesso.') {
    super(message);
  }
}
