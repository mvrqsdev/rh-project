import { DomainError } from '../../../../../core/errors/domain-error';

// O seed pediu um admin com o e-mail de um usuário que não é administrador.
// O seed não promove ninguém: alguém precisa decidir.
export class AdminEmailInUseError extends DomainError {
  constructor(email: string) {
    super(
      `O e-mail ${email} já é de um usuário que não é administrador: use outro SEED_ADMIN_EMAIL.`,
    );
  }
}
