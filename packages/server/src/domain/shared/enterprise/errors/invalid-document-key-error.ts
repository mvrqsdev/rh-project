import { DomainError } from '../../../../core/errors/domain-error';

// Chave de documento fora do formato (o controller responde 400).
export class InvalidDocumentKeyError extends DomainError {
  constructor(key: string) {
    super(
      `Chave de documento inválida: "${key}". Use só letras minúsculas, números, "_" e "-".`,
    );
  }
}
