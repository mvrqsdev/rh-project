import { type Either, right } from '../../../../core/either';
import type { Company } from '../../enterprise/entities/company';
import type { CompaniesRepository } from '../repositories/companies-repository';

export const MAX_COMPANIES_PER_PAGE = 100;
/** Bem acima de qualquer cadastro real; evita um `skip` absurdo no banco. */
export const MAX_COMPANIES_PAGE = 10_000;

export interface ListCompaniesRequest {
  /** De 1 a `MAX_COMPANIES_PAGE`. Abaixo, vira 1; acima, o máximo. */
  page?: number;
  /** Até `MAX_COMPANIES_PER_PAGE`. Padrão 20. */
  perPage?: number;
  /** Parte do nome. Vazio não filtra. */
  name?: string;
  isActive?: boolean;
}

export type ListCompaniesResponse = Either<
  never,
  { companies: Company[]; total: number; page: number; perPage: number }
>;

// Listagem paginada, ordenada pelo nome, com filtro por nome e status.
export class ListCompaniesService {
  constructor(private readonly companiesRepository: CompaniesRepository) {}

  async execute({
    page = 1,
    perPage = 20,
    name,
    isActive,
  }: ListCompaniesRequest): Promise<ListCompaniesResponse> {
    const safePage = Number.isInteger(page)
      ? Math.min(Math.max(page, 1), MAX_COMPANIES_PAGE)
      : 1;
    const safePerPage = Number.isInteger(perPage)
      ? Math.min(Math.max(perPage, 1), MAX_COMPANIES_PER_PAGE)
      : 20;
    const search = name?.trim();

    const { items, total } = await this.companiesRepository.findMany({
      page: safePage,
      perPage: safePerPage,
      ...(search && { name: search }),
      ...(isActive !== undefined && { isActive }),
    });

    return right({
      companies: items,
      total,
      page: safePage,
      perPage: safePerPage,
    });
  }
}
