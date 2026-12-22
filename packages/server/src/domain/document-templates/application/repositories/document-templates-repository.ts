import type {
  Paginated,
  PaginationParams,
} from '../../../../core/repositories/pagination-params';
import type { DocumentTemplate } from '../../enterprise/entities/document-template';

export interface FindManyDocumentTemplatesParams extends PaginationParams {
  /** Parte do nome, sem diferenciar maiúsculas. */
  name?: string;
}

// Implementações: PrismaDocumentTemplatesRepository (infra) e
// InMemoryDocumentTemplatesRepository (test/repositories).
//
// Escopo: `companyId` nulo é o dos templates globais. Com uma empresa, a
// busca vê os globais e os dela, nunca os de outra empresa: um template de
// outra empresa responde como inexistente.
//
// `create` e `save` gravam o template, os documentos que mudaram (a
// `DocumentTemplateItemList`: novos, removidos e alterados) e os eventos de
// domínio no outbox, numa transação, e limpam os eventos depois do commit.
//
// - Nome repetido no escopo (mesmo numa corrida entre dois cadastros):
//   rejeitam com `DocumentTemplateAlreadyExistsError`.
// - `save` de um template alterado ou excluído por outra requisição desde
//   que foi lido: rejeita com `ConcurrentUpdateError`, em vez de sobrescrever
//   a alteração (ou recriar o que foi excluído).
// - `save` de um template que nunca foi gravado: rejeita.
export abstract class DocumentTemplatesRepository {
  /** O template global com este id. */
  abstract findGlobalById(id: string): Promise<DocumentTemplate | null>;
  /** O template com este id, se for global ou desta empresa. */
  abstract findVisibleToCompany(
    companyId: string,
    id: string,
  ): Promise<DocumentTemplate | null>;
  /**
   * O template do escopo (`null`: os globais) com este nome, comparado pelo
   * `DocumentTemplate.nameKey`.
   */
  abstract findByName(
    companyId: string | null,
    name: string,
  ): Promise<DocumentTemplate | null>;
  /** Os globais, ordenados pelo nome. */
  abstract findManyGlobal(
    params: FindManyDocumentTemplatesParams,
  ): Promise<Paginated<DocumentTemplate>>;
  /** Os globais e os da empresa, juntos, ordenados pelo nome. */
  abstract findManyVisibleToCompany(
    companyId: string,
    params: FindManyDocumentTemplatesParams,
  ): Promise<Paginated<DocumentTemplate>>;
  abstract create(template: DocumentTemplate): Promise<void>;
  abstract save(template: DocumentTemplate): Promise<void>;
  /** Exclui o template e os documentos dele. Já excluído: não faz nada. */
  abstract delete(template: DocumentTemplate): Promise<void>;
}
