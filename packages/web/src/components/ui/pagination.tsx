import { Button } from './button';

export interface PaginationProps {
  page: number;
  perPage: number;
  total: number;
  onChange: (page: number) => void;
}

export function Pagination({
  page,
  perPage,
  total,
  onChange,
}: PaginationProps) {
  const pages = Math.max(1, Math.ceil(total / perPage));
  if (pages <= 1 && page <= 1) return null;

  return (
    <nav
      aria-label="Paginação"
      className="flex items-center justify-between gap-4 text-sm text-zinc-600"
    >
      <Button
        variant="secondary"
        disabled={page <= 1}
        // Além do fim (ex.: ?page=9 de 3), volta direto para a última.
        onClick={() => onChange(Math.min(page - 1, pages))}
      >
        Anterior
      </Button>
      <span>
        Página {page} de {pages}
      </span>
      <Button
        variant="secondary"
        disabled={page >= pages}
        onClick={() => onChange(page + 1)}
      >
        Próxima
      </Button>
    </nav>
  );
}
