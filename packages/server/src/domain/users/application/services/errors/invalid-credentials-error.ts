import { DomainError } from '../../../../../core/errors/domain-error';

// E-mail ou senha errados, ou usuário inativo: a mesma resposta para os três,
// para não revelar quais e-mails têm conta nem que uma senha estava certa.
export class InvalidCredentialsError extends DomainError {
  constructor() {
    super('E-mail ou senha inválidos.');
  }
}
