import { DomainError } from '../../../../../core/errors/domain-error';

// E-mail já usado por outro usuário (o controller responde 409).
export class UserAlreadyExistsError extends DomainError {
  constructor(email: string) {
    super(`Já existe um usuário com o e-mail ${email}.`);
  }
}
