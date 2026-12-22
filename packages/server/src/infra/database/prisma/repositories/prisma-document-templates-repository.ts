import { Injectable } from '@nestjs/common';
import { ConcurrentUpdateError } from '../../../../core/errors/errors/concurrent-update-error';
import type { Paginated } from '../../../../core/repositories/pagination-params';
import {
  DocumentTemplatesRepository,
  type FindManyDocumentTemplatesParams,
} from '../../../../domain/document-templates/application/repositories/document-templates-repository';
import { DocumentTemplateAlreadyExistsError } from '../../../../domain/document-templates/application/services/errors/document-template-already-exists-error';
import { DocumentTemplate } from '../../../../domain/document-templates/enterprise/entities/document-template';
import { AggregateTransaction } from '../aggregate-transaction';
import { Prisma } from '../generated/client';
import {
  DOCUMENT_TEMPLATE_INCLUDE,
  PrismaDocumentTemplateMapper,
  type PrismaDocumentTemplateWithDocuments,
} from '../mappers/prisma-document-template-mapper';
import { PrismaService } from '../prisma.service';

// `document_templates.id` e `companies.id` são UUID: um id que não é UUID
// (vindo da URL) responde `null` em vez de um erro do Postgres.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class PrismaDocumentTemplatesRepository implements DocumentTemplatesRepository {
  /**
   * O `updatedAt` de cada template como foi lido (ou gravado). O `save` só
   * grava se a linha ainda tiver esse valor: duas requisições que leram a
   * mesma versão não sobrescrevem uma a outra (travamento otimista). É o
   * que mantém as chaves dos documentos sem repetição sem um índice único.
   */
  private readonly loadedVersions = new WeakMap<
    DocumentTemplate,
    Date | null
  >();

  constructor(
    private readonly prisma: PrismaService,
    private readonly aggregateTransaction: AggregateTransaction,
  ) {}

  async findGlobalById(id: string): Promise<DocumentTemplate | null> {
    if (!UUID.test(id)) {
      return null;
    }

    return this.findFirst({ id, companyId: null });
  }

  async findVisibleToCompany(
    companyId: string,
    id: string,
  ): Promise<DocumentTemplate | null> {
    if (!UUID.test(id) || !UUID.test(companyId)) {
      return null;
    }

    return this.findFirst({
      id,
      OR: [{ companyId: null }, { companyId }],
    });
  }

  async findByName(
    companyId: string | null,
    name: string,
  ): Promise<DocumentTemplate | null> {
    if (companyId !== null && !UUID.test(companyId)) {
      return null;
    }

    return this.findFirst({
      companyId,
      nameKey: DocumentTemplate.nameKey(name),
    });
  }

  findManyGlobal(
    params: FindManyDocumentTemplatesParams,
  ): Promise<Paginated<DocumentTemplate>> {
    return this.findPage({ companyId: null }, params);
  }

  async findManyVisibleToCompany(
    companyId: string,
    params: FindManyDocumentTemplatesParams,
  ): Promise<Paginated<DocumentTemplate>> {
    if (!UUID.test(companyId)) {
      return { items: [], total: 0 };
    }

    return this.findPage({ OR: [{ companyId: null }, { companyId }] }, params);
  }

  async create(template: DocumentTemplate): Promise<void> {
    await this.writing(template, () =>
      this.aggregateTransaction.run(template, async (tx) => {
        await tx.documentTemplate.create({
          data: PrismaDocumentTemplateMapper.toPrisma(template),
        });
        // Template novo: todos os documentos são novos no banco.
        await tx.documentTemplateItem.createMany({
          data: template.documents.map((item) =>
            PrismaDocumentTemplateMapper.itemToPrisma(template, item),
          ),
        });
      }),
    );
    this.committed(template);
  }

  async save(template: DocumentTemplate): Promise<void> {
    const data = PrismaDocumentTemplateMapper.toPrisma(template);
    const loaded = this.loadedVersions.get(template);

    await this.writing(template, () =>
      this.aggregateTransaction.run(template, async (tx) => {
        if (loaded === undefined) {
          // Template que não veio deste repositório: grava sem conferir.
          await tx.documentTemplate.update({ where: { id: data.id }, data });
        } else {
          const { count } = await tx.documentTemplate.updateMany({
            // Com a empresa: um template nunca é gravado fora do escopo.
            where: {
              id: data.id,
              companyId: data.companyId,
              updatedAt: loaded,
            },
            data,
          });
          if (count === 0) {
            // Alterado ou excluído por outra requisição. Lança dentro da
            // transação: nada do save é gravado.
            throw new ConcurrentUpdateError(
              'O template foi alterado ou excluído por outra operação. Tente de novo.',
            );
          }
        }

        // Só a diferença da `DocumentTemplateItemList`: remove, altera e
        // insere, nessa ordem.
        const list = template.items;
        const removed = list
          .getRemovedItems()
          .map((item) => item.id.toString());
        if (removed.length > 0) {
          await tx.documentTemplateItem.deleteMany({
            where: { templateId: data.id, id: { in: removed } },
          });
        }
        for (const item of list.getUpdatedItems()) {
          const { id, templateId, ...changes } =
            PrismaDocumentTemplateMapper.itemToPrisma(template, item);
          await tx.documentTemplateItem.updateMany({
            where: { id, templateId },
            data: changes,
          });
        }
        const added = list.getNewItems();
        if (added.length > 0) {
          await tx.documentTemplateItem.createMany({
            data: added.map((item) =>
              PrismaDocumentTemplateMapper.itemToPrisma(template, item),
            ),
          });
        }
      }),
    );
    this.committed(template);
  }

  async delete(template: DocumentTemplate): Promise<void> {
    // Os documentos saem junto (`ON DELETE CASCADE`).
    await this.prisma.documentTemplate.deleteMany({
      where: {
        id: template.id.toString(),
        companyId: template.companyId?.toString() ?? null,
      },
    });
    this.loadedVersions.delete(template);
  }

  private async findFirst(
    where: Prisma.DocumentTemplateWhereInput,
  ): Promise<DocumentTemplate | null> {
    const raw = await this.prisma.documentTemplate.findFirst({
      where,
      include: DOCUMENT_TEMPLATE_INCLUDE,
    });

    return raw ? this.toDomain(raw) : null;
  }

  private async findPage(
    scope: Prisma.DocumentTemplateWhereInput,
    { page, perPage, name }: FindManyDocumentTemplatesParams,
  ): Promise<Paginated<DocumentTemplate>> {
    const where: Prisma.DocumentTemplateWhereInput = {
      ...scope,
      // O Prisma não escapa os curingas do LIKE: "%" e "_" no nome buscado
      // casariam com qualquer coisa.
      ...(name && {
        name: { contains: escapeLike(name), mode: 'insensitive' },
      }),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.documentTemplate.findMany({
        where,
        include: DOCUMENT_TEMPLATE_INCLUDE,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * perPage,
        take: perPage,
      }),
      this.prisma.documentTemplate.count({ where }),
    ]);

    return { items: rows.map((row) => this.toDomain(row)), total };
  }

  /** Depois do commit: a lista atual vira a base e a versão gravada, a lida. */
  private committed(template: DocumentTemplate): void {
    template.items.commit();
    this.loadedVersions.set(template, template.updatedAt);
  }

  private toDomain(raw: PrismaDocumentTemplateWithDocuments): DocumentTemplate {
    const template = PrismaDocumentTemplateMapper.toDomain(raw);
    this.loadedVersions.set(template, raw.updatedAt);
    return template;
  }

  /** Nome repetido no escopo (índice único, inclusive numa corrida) vira o erro de domínio. */
  private async writing(
    template: DocumentTemplate,
    write: () => Promise<void>,
  ) {
    try {
      await write();
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002' &&
        // Sem adapter, o índice vem em `meta.target`; com o `@prisma/adapter-pg`,
        // em `meta.driverAdapterError.cause.constraint`
        // (`document_templates_company_id_name_key_key` ou
        // `document_templates_global_name_key_key`).
        JSON.stringify(error.meta ?? {}).includes('name_key')
      ) {
        throw new DocumentTemplateAlreadyExistsError(template.name);
      }
      throw error;
    }
  }
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}
