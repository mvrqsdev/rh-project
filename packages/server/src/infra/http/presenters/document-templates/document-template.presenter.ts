import type { DocumentTemplateDTO } from '@rh/contracts';
import type { DocumentTemplate } from '../../../../domain/document-templates/enterprise/entities/document-template';

// O template nas respostas (contrato `documentTemplateSchema`), com os
// documentos em ordem.
export class DocumentTemplatePresenter {
  static toHTTP(template: DocumentTemplate): DocumentTemplateDTO {
    return {
      id: template.id.toString(),
      name: template.name,
      scope: template.isGlobal ? 'global' : 'company',
      documents: template.documents.map((item) => ({
        id: item.id.toString(),
        label: item.label,
        key: item.key.value,
        instruction: item.instruction,
        maxFiles: item.maxFiles,
      })),
      createdAt: template.createdAt.toISOString(),
      updatedAt: template.updatedAt?.toISOString() ?? null,
    };
  }
}
