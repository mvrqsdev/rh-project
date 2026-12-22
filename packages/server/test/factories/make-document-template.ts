import type { UniqueEntityID } from '../../src/core/entities/unique-entity-id';
import {
  DocumentTemplate,
  type DocumentTemplateDocumentInput,
} from '../../src/domain/document-templates/enterprise/entities/document-template';

/**
 * Um template válido pelas regras do agregado (`DocumentTemplate.new`). Sem
 * `companyId`, é global.
 */
export function makeDocumentTemplate(
  override: {
    companyId?: UniqueEntityID | null;
    name?: string;
    documents?: DocumentTemplateDocumentInput[];
  } = {},
): DocumentTemplate {
  const result = DocumentTemplate.new({
    companyId: override.companyId ?? null,
    name: override.name ?? 'Documentação Básica',
    documents: override.documents ?? [
      { label: 'RG', key: 'rg', instruction: 'Frente e verso.' },
      { label: 'CPF', key: 'cpf' },
    ],
  });
  if (result.isLeft()) {
    throw result.value;
  }
  return result.value;
}
