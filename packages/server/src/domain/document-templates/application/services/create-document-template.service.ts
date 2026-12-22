import { type Either, left, right } from '../../../../core/either';
import { UniqueEntityID } from '../../../../core/entities/unique-entity-id';
import {
  DocumentTemplate,
  type DocumentTemplateDocumentInput,
  type DocumentTemplateError,
} from '../../enterprise/entities/document-template';
import type { DocumentTemplatesRepository } from '../repositories/document-templates-repository';
import type { DocumentTemplateScope } from './document-template-scope';
import { DocumentTemplateAlreadyExistsError } from './errors/document-template-already-exists-error';

export interface CreateDocumentTemplateRequest {
  /** `null`: template global (só administradores chegam aqui com `null`). */
  companyId: DocumentTemplateScope;
  name: string;
  documents: DocumentTemplateDocumentInput[];
}

export type CreateDocumentTemplateResponse = Either<
  DocumentTemplateError | DocumentTemplateAlreadyExistsError,
  { template: DocumentTemplate }
>;

export class CreateDocumentTemplateService {
  constructor(private readonly repository: DocumentTemplatesRepository) {}

  async execute({
    companyId,
    name,
    documents,
  }: CreateDocumentTemplateRequest): Promise<CreateDocumentTemplateResponse> {
    const created = DocumentTemplate.new({
      companyId: companyId === null ? null : new UniqueEntityID(companyId),
      name,
      documents,
    });
    if (created.isLeft()) {
      return left(created.value);
    }
    const template = created.value;

    if (await this.repository.findByName(companyId, template.name)) {
      return left(new DocumentTemplateAlreadyExistsError(template.name));
    }

    try {
      await this.repository.create(template);
    } catch (error) {
      // Outro cadastro com o mesmo nome ganhou a corrida (índice único).
      if (error instanceof DocumentTemplateAlreadyExistsError) {
        return left(error);
      }
      throw error;
    }

    return right({ template });
  }
}
