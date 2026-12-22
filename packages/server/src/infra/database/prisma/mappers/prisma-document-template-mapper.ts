import { UniqueEntityID } from '../../../../core/entities/unique-entity-id';
import { DocumentTemplate } from '../../../../domain/document-templates/enterprise/entities/document-template';
import { DocumentTemplateItem } from '../../../../domain/document-templates/enterprise/entities/document-template-item';
import { DocumentTemplateItemList } from '../../../../domain/document-templates/enterprise/entities/document-template-item-list';
import { DocumentKey } from '../../../../domain/shared/enterprise/value-objects/document-key';
import type {
  Prisma,
  DocumentTemplate as PrismaDocumentTemplate,
  DocumentTemplateItem as PrismaDocumentTemplateItem,
} from '../generated/client';

/** O template com os documentos (`include: DOCUMENT_TEMPLATE_INCLUDE`). */
export type PrismaDocumentTemplateWithDocuments = PrismaDocumentTemplate & {
  documents: PrismaDocumentTemplateItem[];
};

/** Carrega os documentos junto com o template, em ordem: o agregado precisa deles. */
export const DOCUMENT_TEMPLATE_INCLUDE = {
  documents: { orderBy: { position: 'asc' } },
} satisfies Prisma.DocumentTemplateInclude;

// Converte entre o agregado e os modelos do Prisma. Os documentos não entram
// no `toPrisma` do template: o repositório grava só a diferença da
// `DocumentTemplateItemList`, com `itemToPrisma`.
export class PrismaDocumentTemplateMapper {
  static toDomain(raw: PrismaDocumentTemplateWithDocuments): DocumentTemplate {
    return DocumentTemplate.create(
      {
        companyId: raw.companyId ? new UniqueEntityID(raw.companyId) : null,
        name: raw.name,
        items: new DocumentTemplateItemList(
          raw.documents.map((item) =>
            DocumentTemplateItem.create(
              {
                label: item.label,
                // Validada ao entrar: o banco só tem chaves que passaram pelo domínio.
                key: DocumentKey.fromTrusted(item.key),
                instruction: item.instruction,
                maxFiles: item.maxFiles,
                position: item.position,
              },
              new UniqueEntityID(item.id),
            ),
          ),
        ),
        createdAt: raw.createdAt,
        updatedAt: raw.updatedAt,
      },
      new UniqueEntityID(raw.id),
    );
  }

  static toPrisma(
    template: DocumentTemplate,
  ): Prisma.DocumentTemplateUncheckedCreateInput {
    return {
      id: template.id.toString(),
      companyId: template.companyId?.toString() ?? null,
      name: template.name,
      nameKey: template.nameKey,
      createdAt: template.createdAt,
      updatedAt: template.updatedAt,
    };
  }

  static itemToPrisma(
    template: DocumentTemplate,
    item: DocumentTemplateItem,
  ): Prisma.DocumentTemplateItemUncheckedCreateInput {
    return {
      id: item.id.toString(),
      templateId: template.id.toString(),
      position: item.position,
      label: item.label,
      key: item.key.value,
      instruction: item.instruction,
      maxFiles: item.maxFiles,
    };
  }
}
