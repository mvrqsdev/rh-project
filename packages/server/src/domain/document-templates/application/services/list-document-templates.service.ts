import { type Either, right } from '../../../../core/either';
import type { DocumentTemplate } from '../../enterprise/entities/document-template';
import type { DocumentTemplatesRepository } from '../repositories/document-templates-repository';
import type { DocumentTemplateScope } from './document-template-scope';

export const MAX_TEMPLATES_PER_PAGE = 100;
/** Bem acima de qualquer cadastro real; evita um `skip` absurdo no banco. */
export const MAX_TEMPLATES_PAGE = 10_000;

export interface ListDocumentTemplatesRequest {
  /** `null`: só os globais. Com empresa: os globais e os dela, juntos. */
  companyId: DocumentTemplateScope;
  /** De 1 a `MAX_TEMPLATES_PAGE`. Abaixo, vira 1; acima, o máximo. */
  page?: number;
  /** Até `MAX_TEMPLATES_PER_PAGE`. Padrão 20. */
  perPage?: number;
  /** Parte do nome. Vazio não filtra. */
  name?: string;
}

export type ListDocumentTemplatesResponse = Either<
  never,
  {
    templates: DocumentTemplate[];
    total: number;
    page: number;
    perPage: number;
  }
>;

// Listagem paginada, ordenada pelo nome, com filtro por nome.
export class ListDocumentTemplatesService {
  constructor(private readonly repository: DocumentTemplatesRepository) {}

  async execute({
    companyId,
    page = 1,
    perPage = 20,
    name,
  }: ListDocumentTemplatesRequest): Promise<ListDocumentTemplatesResponse> {
    const safePage = Number.isInteger(page)
      ? Math.min(Math.max(page, 1), MAX_TEMPLATES_PAGE)
      : 1;
    const safePerPage = Number.isInteger(perPage)
      ? Math.min(Math.max(perPage, 1), MAX_TEMPLATES_PER_PAGE)
      : 20;
    const search = name?.trim();
    const params = {
      page: safePage,
      perPage: safePerPage,
      ...(search && { name: search }),
    };

    const { items, total } =
      companyId === null
        ? await this.repository.findManyGlobal(params)
        : await this.repository.findManyVisibleToCompany(companyId, params);

    return right({
      templates: items,
      total,
      page: safePage,
      perPage: safePerPage,
    });
  }
}
