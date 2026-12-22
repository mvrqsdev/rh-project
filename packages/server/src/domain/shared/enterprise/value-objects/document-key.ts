import { type Either, left, right } from '../../../../core/either';
import { ValueObject } from '../../../../core/entities/value-object';
import { InvalidDocumentKeyError } from '../errors/invalid-document-key-error';

export const MAX_DOCUMENT_KEY_LENGTH = 100;

export const DOCUMENT_KEY_PATTERN = /^[a-z0-9_-]+$/;

// Chave de um documento pedido ao colaborador (ex.: `diploma_medicina`):
// minúsculas, números, `_` e `-`, até 100 caracteres. Identifica o documento
// dentro do template e, depois, dentro da solicitação de documentação.
export class DocumentKey extends ValueObject<{ value: string }> {
  get value(): string {
    return this.props.value;
  }

  static create(raw: string): Either<InvalidDocumentKeyError, DocumentKey> {
    if (
      raw.length > MAX_DOCUMENT_KEY_LENGTH ||
      !DOCUMENT_KEY_PATTERN.test(raw)
    ) {
      return left(new InvalidDocumentKeyError(raw));
    }

    return right(new DocumentKey({ value: raw }));
  }

  /** Para valores que já vieram validados do banco. */
  static fromTrusted(value: string): DocumentKey {
    return new DocumentKey({ value });
  }

  toString(): string {
    return this.props.value;
  }
}
