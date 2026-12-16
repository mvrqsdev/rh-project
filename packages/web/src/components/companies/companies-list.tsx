'use client';

import {
  type CompanyDTO,
  type ListCompaniesQuery,
  listCompaniesQuerySchema,
} from '@rh/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { type FormEvent, useLayoutEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { CompanyLogo } from '@/components/ui/company-logo';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Pagination } from '@/components/ui/pagination';
import { Spinner } from '@/components/ui/spinner';
import { changeCompanyStatus } from '@/lib/api/companies';
import { formatCnpj } from '@/lib/cnpj';
import { invalidateCompanies, useCompaniesList } from '@/lib/companies/queries';
import { errorMessage } from '@/lib/errors';
import { param } from '@/lib/url-params';
import { usePageNotice } from '@/lib/use-page-notice';
import { CompanyStatusBadge } from './company-status';

export const COMPANIES_PER_PAGE = 20;

const { shape } = listCompaniesQuerySchema;

/**
 * Os filtros vêm da URL: o voltar do navegador mantém a busca e a página.
 * Um valor fora do contrato é ignorado.
 */
export function queryFromParams(params: URLSearchParams): ListCompaniesQuery {
  return {
    page: param(shape.page, params.get('page')) ?? 1,
    perPage: COMPANIES_PER_PAGE,
    name: param(shape.name, params.get('name')),
    status: param(shape.status, params.get('status')),
  };
}

export function CompaniesList() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const query = queryFromParams(searchParams);
  const queryClient = useQueryClient();
  const companies = useCompaniesList(query);
  const [notice, setNotice] = usePageNotice('/empresas');
  const [target, setTarget] = useState<CompanyDTO | null>(null);

  // Saindo da página com a confirmação aberta, ela não reaparece na volta
  // (o Next guarda o estado da página escondida).
  useLayoutEffect(() => () => setTarget(null), []);

  function navigate(
    changes: Partial<Record<keyof ListCompaniesQuery, string>>,
  ) {
    const params = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(changes)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    // Filtro novo volta para a primeira página.
    if (!('page' in changes)) params.delete('page');
    const search = params.toString();
    router.replace(search ? `/empresas?${search}` : '/empresas');
  }

  function onSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get('name');
    navigate({ name: typeof value === 'string' ? value.trim() : '' });
  }

  const statusChange = useMutation({
    mutationFn: (company: CompanyDTO) =>
      changeCompanyStatus(company.id, !company.isActive),
    onSuccess: (company) => {
      setTarget(null);
      setNotice({
        tone: 'success',
        message: company.isActive
          ? `${company.name} foi ativada.`
          : `${company.name} foi desativada.`,
      });
      return invalidateCompanies(queryClient);
    },
    onError: (error) => {
      setTarget(null);
      setNotice({ tone: 'error', message: errorMessage(error) });
    },
  });

  const deactivating = target?.isActive ?? true;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold text-zinc-900">Empresas</h1>
        <Link
          href="/empresas/nova"
          className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
        >
          Nova empresa
        </Link>
      </div>

      {notice && <Alert tone={notice.tone}>{notice.message}</Alert>}

      <div className="flex flex-wrap items-end gap-3">
        <form
          role="search"
          onSubmit={onSearch}
          className="flex min-w-64 flex-1 items-end gap-2"
        >
          <label className="flex flex-1 flex-col gap-1 text-sm font-medium text-zinc-800">
            Nome
            <input
              key={query.name ?? ''}
              name="name"
              type="search"
              defaultValue={query.name ?? ''}
              className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm font-normal"
            />
          </label>
          <Button type="submit" variant="secondary">
            Buscar
          </Button>
        </form>
        <label className="flex flex-col gap-1 text-sm font-medium text-zinc-800">
          Status
          <select
            value={query.status ?? ''}
            onChange={(event) => navigate({ status: event.target.value })}
            className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm font-normal"
          >
            <option value="">Todas</option>
            <option value="active">Ativas</option>
            <option value="inactive">Inativas</option>
          </select>
        </label>
      </div>

      {companies.isPending ? (
        <Spinner />
      ) : companies.isError ? (
        <div className="flex flex-col items-start gap-3">
          <Alert tone="error">{errorMessage(companies.error)}</Alert>
          <Button variant="secondary" onClick={() => companies.refetch()}>
            Tentar de novo
          </Button>
        </div>
      ) : companies.data.companies.length === 0 ? (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-zinc-600">
            {companies.data.total > 0
              ? 'Não há empresas nesta página.'
              : 'Nenhuma empresa encontrada.'}
          </p>
          {/* Página além do fim: a paginação continua para voltar. */}
          <Pagination
            page={companies.data.page}
            perPage={companies.data.perPage}
            total={companies.data.total}
            onChange={(page) => navigate({ page: String(page) })}
          />
        </div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase tracking-wide text-zinc-500">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    Empresa
                  </th>
                  <th scope="col" className="px-4 py-3">
                    CNPJ
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3">
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {companies.data.companies.map((company) => (
                  <tr key={company.id}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <CompanyLogo
                          name={company.name}
                          logoUrl={company.logoUrl}
                          size="md"
                        />
                        <span className="font-medium text-zinc-900">
                          {company.name}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-zinc-700 tabular-nums">
                      {formatCnpj(company.cnpj)}
                    </td>
                    <td className="px-4 py-3">
                      <CompanyStatusBadge isActive={company.isActive} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2 whitespace-nowrap">
                        <Link
                          href={`/empresas/${company.id}`}
                          aria-label={`Editar ${company.name}`}
                          className="rounded-md px-3 py-1.5 text-sm font-medium text-brand-700 hover:bg-brand-50"
                        >
                          Editar
                        </Link>
                        <Button
                          variant="ghost"
                          aria-label={`${company.isActive ? 'Desativar' : 'Ativar'} ${company.name}`}
                          onClick={() => setTarget(company)}
                        >
                          {company.isActive ? 'Desativar' : 'Ativar'}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={companies.data.page}
            perPage={companies.data.perPage}
            total={companies.data.total}
            onChange={(page) => navigate({ page: String(page) })}
          />
        </>
      )}

      <ConfirmDialog
        open={target !== null}
        title={deactivating ? 'Desativar empresa?' : 'Ativar empresa?'}
        confirmLabel={deactivating ? 'Desativar' : 'Ativar'}
        confirmVariant={deactivating ? 'danger' : 'primary'}
        loading={statusChange.isPending}
        onCancel={() => setTarget(null)}
        onConfirm={() => target && statusChange.mutate(target)}
      >
        {target &&
          (deactivating ? (
            <p>
              {target.name} deixa de aparecer para o RH e não pode ser vinculada
              a novos usuários. Os vínculos atuais e o histórico são mantidos, e
              dá para ativar de novo depois.
            </p>
          ) : (
            <p>
              {target.name} volta a aparecer para o RH vinculado a ela e pode
              ser vinculada a novos usuários.
            </p>
          ))}
      </ConfirmDialog>
    </div>
  );
}
