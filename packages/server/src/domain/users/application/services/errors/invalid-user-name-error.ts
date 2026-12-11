import { DomainError } from '../../../../../core/errors/domain-error';

export const MAX_USER_NAME_LENGTH = 200;

// Nome vazio (só espaços) ou longo demais (o controller responde 400).
export class InvalidUserNameError extends DomainError {
  constructor() {
    super(
      `O nome do usuário é obrigatório e tem até ${MAX_USER_NAME_LENGTH} caracteres.`,
    );
  }
}

export function isValidUserName(name: string): boolean {
  const trimmed = name.trim();
  return trimmed.length > 0 && trimmed.length <= MAX_USER_NAME_LENGTH;
}
