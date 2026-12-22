import { type Either, left, right } from '../../../../core/either';
import type { NotAllowedError } from '../../../../core/errors/errors/not-allowed-error';
import type { ResourceNotFoundError } from '../../../../core/errors/errors/resource-not-found-error';
import type { DocumentTemplatesRepository } from '../repositories/document-templates-repository';
import {
  type DocumentTemplateScope,
  findEditableInScope,
} from './document-template-scope';

export interface DeleteDocumentTemplateRequest {
  /** `null`: um template global. Com empresa, só os dela (global: 403). */
  companyId: DocumentTemplateScope;
  templateId: string;
}

export type DeleteDocumentTemplateResponse = Either<
  ResourceNotFoundError | NotAllowedError,
  null
>;

// Exclui de verdade: as solicitações já criadas guardam uma cópia dos
// documentos, então nada depende do template.
export class DeleteDocumentTemplateService {
  constructor(private readonly repository: DocumentTemplatesRepository) {}

  async execute({
    companyId,
    templateId,
  }: DeleteDocumentTemplateRequest): Promise<DeleteDocumentTemplateResponse> {
    const found = await findEditableInScope(
      this.repository,
      companyId,
      templateId,
    );
    if (found.isLeft()) {
      return left(found.value);
    }

    await this.repository.delete(found.value);

    return right(null);
  }
}
