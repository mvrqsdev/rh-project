import { DomainError } from '../../../../core/errors/domain-error';

export class InvalidCnpjError extends DomainError {
  constructor(cnpj: string) {
    super(`CNPJ inválido: ${cnpj}.`);
  }
}
