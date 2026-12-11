import { type Either, right } from '../../../../core/either';
import type { User, UserStatus } from '../../enterprise/entities/user';
import type { UsersRepository } from '../repositories/users-repository';

export const MAX_USERS_PER_PAGE = 100;
/** Bem acima de qualquer cadastro real; evita um `skip` absurdo no banco. */
export const MAX_USERS_PAGE = 10_000;

export interface ListUsersRequest {
  /** De 1 a `MAX_USERS_PAGE`. Abaixo, vira 1; acima, o máximo. */
  page?: number;
  /** Até `MAX_USERS_PER_PAGE`. Padrão 20. */
  perPage?: number;
  /** Parte do nome ou do e-mail. Vazio não filtra. */
  search?: string;
  status?: UserStatus;
  companyId?: string;
}

export type ListUsersResponse = Either<
  never,
  { users: User[]; total: number; page: number; perPage: number }
>;

// Listagem paginada, ordenada pelo nome, com filtro por nome ou e-mail,
// status e empresa.
export class ListUsersService {
  constructor(private readonly usersRepository: UsersRepository) {}

  async execute({
    page = 1,
    perPage = 20,
    search,
    status,
    companyId,
  }: ListUsersRequest): Promise<ListUsersResponse> {
    const safePage = Number.isInteger(page)
      ? Math.min(Math.max(page, 1), MAX_USERS_PAGE)
      : 1;
    const safePerPage = Number.isInteger(perPage)
      ? Math.min(Math.max(perPage, 1), MAX_USERS_PER_PAGE)
      : 20;
    const term = search?.trim();

    const { items, total } = await this.usersRepository.findMany({
      page: safePage,
      perPage: safePerPage,
      ...(term && { search: term }),
      ...(status && { status }),
      ...(companyId && { companyId }),
    });

    return right({
      users: items,
      total,
      page: safePage,
      perPage: safePerPage,
    });
  }
}
