import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { DomainError } from '../../../../core/errors/domain-error';
import { ConcurrentUpdateError } from '../../../../core/errors/errors/concurrent-update-error';
import { NotAllowedError } from '../../../../core/errors/errors/not-allowed-error';
import { ResourceNotFoundError } from '../../../../core/errors/errors/resource-not-found-error';
import { DocumentTemplateAlreadyExistsError } from '../../../../domain/document-templates/application/services/errors/document-template-already-exists-error';

/**
 * 404 para template que não existe (ou de outra empresa), 403 para o RH
 * alterando um global, 409 para nome repetido no escopo ou documento que
 * outra pessoa já removeu do template, e 400 para o resto
 * (as regras do agregado).
 */
export function documentTemplateHttpError(error: DomainError): Error {
  if (error instanceof ResourceNotFoundError) {
    return new NotFoundException(error.message);
  }
  if (error instanceof NotAllowedError) {
    return new ForbiddenException(error.message);
  }
  if (
    error instanceof DocumentTemplateAlreadyExistsError ||
    error instanceof ConcurrentUpdateError
  ) {
    return new ConflictException(error.message);
  }
  return new BadRequestException(error.message);
}
