import { DomainError } from '../../../../../core/errors/domain-error';

export const MAX_COMPANY_NAME_LENGTH = 200;

// Nome vazio (só espaços) ou longo demais (o controller responde 400).
export class InvalidCompanyNameError extends DomainError {
  constructor() {
    super(
      `O nome da empresa é obrigatório e tem até ${MAX_COMPANY_NAME_LENGTH} caracteres.`,
    );
  }
}

export function isValidCompanyName(name: string): boolean {
  const trimmed = name.trim();
  return trimmed.length > 0 && trimmed.length <= MAX_COMPANY_NAME_LENGTH;
}
