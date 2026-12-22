import type { Paginated } from '../../src/core/repositories/pagination-params';
import type {
  DocumentTemplatesRepository,
  FindManyDocumentTemplatesParams,
} from '../../src/domain/document-templates/application/repositories/document-templates-repository';
import { DocumentTemplateAlreadyExistsError } from '../../src/domain/document-templates/application/services/errors/document-template-already-exists-error';
import { DocumentTemplate } from '../../src/domain/document-templates/enterprise/entities/document-template';
import { InMemoryOutbox } from '../events/in-memory-outbox';

// Substituto do PrismaDocumentTemplatesRepository nos testes unitários. Como
// o repositório real, grava os eventos no outbox, limpa os eventos e faz
// `commit()` da lista de documentos ao salvar. Falha onde o banco falharia:
// `create` com id repetido, nome repetido no escopo
// (`DocumentTemplateAlreadyExistsError`) e `save` de um template que não
// existe.
export class InMemoryDocumentTemplatesRepository implements DocumentTemplatesRepository {
  readonly items: DocumentTemplate[] = [];

  constructor(readonly outbox = new InMemoryOutbox()) {}

  findGlobalById(id: string): Promise<DocumentTemplate | null> {
    return Promise.resolve(
      this.items.find((item) => item.isGlobal && this.hasId(item, id)) ?? null,
    );
  }

  findVisibleToCompany(
    companyId: string,
    id: string,
  ): Promise<DocumentTemplate | null> {
    return Promise.resolve(
      this.items.find(
        (item) =>
          this.hasId(item, id) && (item.isGlobal || item.belongsTo(companyId)),
      ) ?? null,
    );
  }

  findByName(
    companyId: string | null,
    name: string,
  ): Promise<DocumentTemplate | null> {
    const nameKey = DocumentTemplate.nameKey(name);

    return Promise.resolve(
      this.items.find(
        (item) => this.inScope(item, companyId) && item.nameKey === nameKey,
      ) ?? null,
    );
  }

  findManyGlobal(
    params: FindManyDocumentTemplatesParams,
  ): Promise<Paginated<DocumentTemplate>> {
    return this.page((item) => item.isGlobal, params);
  }

  findManyVisibleToCompany(
    companyId: string,
    params: FindManyDocumentTemplatesParams,
  ): Promise<Paginated<DocumentTemplate>> {
    return this.page(
      (item) => item.isGlobal || item.belongsTo(companyId),
      params,
    );
  }

  create(template: DocumentTemplate): Promise<void> {
    if (this.items.some((item) => item.id.equals(template.id))) {
      return Promise.reject(
        new Error(`Template ${template.id.toString()} já existe.`),
      );
    }
    if (this.nameTakenByAnother(template)) {
      return Promise.reject(
        new DocumentTemplateAlreadyExistsError(template.name),
      );
    }

    this.items.push(template);
    this.commit(template);
    return Promise.resolve();
  }

  save(template: DocumentTemplate): Promise<void> {
    const index = this.items.findIndex((item) => item.id.equals(template.id));
    if (index === -1) {
      return Promise.reject(
        new Error(
          `Template ${template.id.toString()} não existe: grave com create() antes do save().`,
        ),
      );
    }
    if (this.nameTakenByAnother(template)) {
      return Promise.reject(
        new DocumentTemplateAlreadyExistsError(template.name),
      );
    }

    this.items[index] = template;
    this.commit(template);
    return Promise.resolve();
  }

  delete(template: DocumentTemplate): Promise<void> {
    const index = this.items.findIndex((item) => item.id.equals(template.id));
    if (index !== -1) {
      this.items.splice(index, 1);
    }
    return Promise.resolve();
  }

  private page(
    visible: (item: DocumentTemplate) => boolean,
    { page, perPage, name }: FindManyDocumentTemplatesParams,
  ): Promise<Paginated<DocumentTemplate>> {
    const term = name?.toLowerCase();
    const matching = this.items
      .filter(
        (item) =>
          visible(item) && (!term || item.name.toLowerCase().includes(term)),
      )
      .sort(
        (a, b) =>
          a.name.localeCompare(b.name, 'pt-BR') ||
          a.id.toString().localeCompare(b.id.toString()),
      );

    return Promise.resolve({
      items: matching.slice((page - 1) * perPage, page * perPage),
      total: matching.length,
    });
  }

  /** Como o Postgres (coluna uuid), aceita o id em maiúsculas. */
  private hasId(item: DocumentTemplate, id: string): boolean {
    return item.id.toString() === id.toLowerCase();
  }

  private inScope(item: DocumentTemplate, companyId: string | null): boolean {
    return companyId === null ? item.isGlobal : item.belongsTo(companyId);
  }

  private nameTakenByAnother(template: DocumentTemplate): boolean {
    const companyId = template.companyId?.toString() ?? null;
    return this.items.some(
      (item) =>
        !item.id.equals(template.id) &&
        this.inScope(item, companyId) &&
        item.nameKey === template.nameKey,
    );
  }

  private commit(template: DocumentTemplate): void {
    this.outbox.add(template);
    template.clearEvents();
    template.items.commit();
  }
}
