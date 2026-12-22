import { type Either, left, right } from '../../../../core/either';
import type { NotAllowedError } from '../../../../core/errors/errors/not-allowed-error';
import type { ResourceNotFoundError } from '../../../../core/errors/errors/resource-not-found-error';
import type {
  DocumentTemplate,
  DocumentTemplateDocumentInput,
  DocumentTemplateError,
} from '../../enterprise/entities/document-template';
import type { DocumentTemplatesRepository } from '../repositories/document-templates-repository';
import {
  type DocumentTemplateScope,
  findEditableInScope,
} from './document-template-scope';
import { DocumentTemplateAlreadyExistsError } from './errors/document-template-already-exists-error';

export interface EditDocumentTemplateRequest {
  /** `null`: um template global. Com empresa, só os dela (global: 403). */
  companyId: DocumentTemplateScope;
  templateId: string;
  name: string;
  /** A lista inteira, na ordem nova (veja `DocumentTemplate.edit`). */
  documents: DocumentTemplateDocumentInput[];
}

export type EditDocumentTemplateResponse = Either<
  | ResourceNotFoundError
  | NotAllowedError
  | DocumentTemplateError
  | DocumentTemplateAlreadyExistsError,
  { template: DocumentTemplate }
>;

export class EditDocumentTemplateService {
  constructor(private readonly repository: DocumentTemplatesRepository) {}

  async execute({
    companyId,
    templateId,
    name,
    documents,
  }: EditDocumentTemplateRequest): Promise<EditDocumentTemplateResponse> {
    const found = await findEditableInScope(
      this.repository,
      companyId,
      templateId,
    );
    if (found.isLeft()) {
      return left(found.value);
    }
    const template = found.value;

    const edited = template.edit({ name, documents });
    if (edited.isLeft()) {
      return left(edited.value);
    }

    const sameName = await this.repository.findByName(companyId, template.name);
    if (sameName && !sameName.id.equals(template.id)) {
      return left(new DocumentTemplateAlreadyExistsError(template.name));
    }

    try {
      await this.repository.save(template);
    } catch (error) {
      // Outro template pegou o nome entre a busca e o save (índice único).
      if (error instanceof DocumentTemplateAlreadyExistsError) {
        return left(error);
      }
      throw error;
    }

    return right({ template });
  }
}
