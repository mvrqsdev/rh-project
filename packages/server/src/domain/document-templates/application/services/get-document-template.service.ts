import { type Either, left, right } from '../../../../core/either';
import type { ResourceNotFoundError } from '../../../../core/errors/errors/resource-not-found-error';
import type { DocumentTemplate } from '../../enterprise/entities/document-template';
import type { DocumentTemplatesRepository } from '../repositories/document-templates-repository';
import {
  type DocumentTemplateScope,
  findInScope,
} from './document-template-scope';

export interface GetDocumentTemplateRequest {
  /** `null`: só os globais. Com empresa: os dela e os globais. */
  companyId: DocumentTemplateScope;
  templateId: string;
}

export type GetDocumentTemplateResponse = Either<
  ResourceNotFoundError,
  { template: DocumentTemplate }
>;

export class GetDocumentTemplateService {
  constructor(private readonly repository: DocumentTemplatesRepository) {}

  async execute({
    companyId,
    templateId,
  }: GetDocumentTemplateRequest): Promise<GetDocumentTemplateResponse> {
    const found = await findInScope(this.repository, companyId, templateId);
    if (found.isLeft()) {
      return left(found.value);
    }

    return right({ template: found.value });
  }
}
