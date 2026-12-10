import { DomainError } from '../../../../../core/errors/domain-error';

// CNPJ já cadastrado em outra empresa (o controller responde 409).
export class CompanyAlreadyExistsError extends DomainError {
  constructor(cnpj: string) {
    super(`Já existe uma empresa com o CNPJ ${cnpj}.`);
  }
}
