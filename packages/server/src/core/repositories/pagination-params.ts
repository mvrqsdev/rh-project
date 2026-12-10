// Paginação dos repositórios: `page` começa em 1.
export interface PaginationParams {
  page: number;
  perPage: number;
}

export interface Paginated<T> {
  items: T[];
  /** Total de itens com os mesmos filtros, em todas as páginas. */
  total: number;
}
