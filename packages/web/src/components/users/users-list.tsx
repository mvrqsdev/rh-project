'use client';

import {
  type ListUsersQuery,
  listUsersQuerySchema,
  type UserDTO,
  USER_STATUSES,
} from '@rh/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Pagination } from '@/components/ui/pagination';
import { Spinner } from '@/components/ui/spinner';
import { changeUserStatus, resendFirstAccess } from '@/lib/api/users';
import { useSessionUser } from '@/lib/auth/session';
import { errorMessage } from '@/lib/errors';
import { peekFlash } from '@/lib/flash';
import { USERS_KEY, useAllCompanies, useUsersList } from '@/lib/users/queries';
import { USER_STATUS_LABELS, UserStatusBadge } from './user-status';

export const USERS_PER_PAGE = 20;

const { shape } = listUsersQuerySchema;

/** Um valor da URL validado pelo contrato; inválido ou vazio, fica de fora. */
function param<T>(
  schema: { safeParse(value: unknown): { success: boolean; data?: T } },
  value: string | null,
): T | undefined {
  if (value === null || value.trim() === '') return undefined;
  const result = schema.safeParse(value.trim());
  return result.success ? result.data : undefined;
}

/**
 * Os filtros vêm da URL: o voltar do navegador mantém a busca e a página.
 * Um valor fora do contrato (página além do limite, empresa que não é UUID)
 * é ignorado, em vez de virar um 400 que a tela não conseguiria limpar.
 */
export function queryFromParams(params: URLSearchParams): ListUsersQuery {
  return {
    page: param(shape.page, params.get('page')) ?? 1,
    perPage: USERS_PER_PAGE,
    search: param(shape.search, params.get('search')),
    status: param(shape.status, params.get('status')),
    companyId: param(shape.companyId, params.get('companyId'))?.toLowerCase(),
  };
}

type PendingAction = { kind: 'status'; user: UserDTO } | null;

export function UsersList() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const query = queryFromParams(searchParams);
  const queryClient = useQueryClient();
  const { data: me } = useSessionUser();
  const users = useUsersList(query);
  const companies = useAllCompanies();
  const [notice, setNotice] = useState<{
    tone: 'success' | 'error';
    message: string;
  } | null>(() => {
    const flash = peekFlash();
    return flash ? { tone: 'success', message: flash } : null;
  });
  const [pending, setPending] = useState<PendingAction>(null);

  function navigate(changes: Partial<Record<keyof ListUsersQuery, string>>) {
    const params = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(changes)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    // Filtro novo volta para a primeira página.
    if (!('page' in changes)) params.delete('page');
    const search = params.toString();
    router.replace(search ? `/usuarios?${search}` : '/usuarios');
  }

  function onSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get('search');
    navigate({ search: typeof value === 'string' ? value.trim() : '' });
  }

  const statusChange = useMutation({
    mutationFn: (user: UserDTO) =>
      changeUserStatus(user.id, user.status === 'inactive'),
    onSuccess: (user) => {
      setPending(null);
      setNotice({
        tone: 'success',
        message:
          user.status === 'inactive'
            ? `${user.name} foi desativado e perdeu o acesso na hora.`
            : user.status === 'pending'
              ? `${user.name} foi ativado. Um novo link de primeiro acesso foi enviado para ${user.email}.`
              : `${user.name} foi ativado.`,
      });
      return queryClient.invalidateQueries({ queryKey: USERS_KEY });
    },
    onError: (error) => {
      setPending(null);
      setNotice({ tone: 'error', message: errorMessage(error) });
    },
  });

  const resend = useMutation({
    mutationFn: (user: UserDTO) => resendFirstAccess(user.id),
    onSuccess: (_, user) =>
      setNotice({
        tone: 'success',
        message: `Link de primeiro acesso reenviado para ${user.email}. O link anterior deixou de valer.`,
      }),
    onError: (error) =>
      setNotice({ tone: 'error', message: errorMessage(error) }),
  });

  const target = pending?.user;
  const deactivating = target?.status !== 'inactive';

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold text-zinc-900">Usuários</h1>
        <Link
          href="/usuarios/novo"
          className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
        >
          Novo usuário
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
            Nome ou e-mail
            <input
              key={query.search ?? ''}
              name="search"
              type="search"
              defaultValue={query.search ?? ''}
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
            <option value="">Todos</option>
            {USER_STATUSES.map((status) => (
              <option key={status} value={status}>
                {USER_STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium text-zinc-800">
          Empresa
          <select
            value={query.companyId ?? ''}
            onChange={(event) => navigate({ companyId: event.target.value })}
            className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm font-normal"
          >
            <option value="">Todas</option>
            {companies.data?.map((company) => (
              <option key={company.id} value={company.id}>
                {company.isActive ? company.name : `${company.name} (inativa)`}
              </option>
            ))}
          </select>
        </label>
      </div>

      {users.isPending ? (
        <Spinner />
      ) : users.isError ? (
        <div className="flex flex-col items-start gap-3">
          <Alert tone="error">{errorMessage(users.error)}</Alert>
          <Button variant="secondary" onClick={() => users.refetch()}>
            Tentar de novo
          </Button>
        </div>
      ) : users.data.users.length === 0 ? (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-zinc-600">
            {users.data.total > 0
              ? 'Não há usuários nesta página.'
              : 'Nenhum usuário encontrado.'}
          </p>
          {/* Página além do fim (ex.: o último da página foi filtrado fora):
              a paginação continua para voltar. */}
          <Pagination
            page={users.data.page}
            perPage={users.data.perPage}
            total={users.data.total}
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
                    Nome
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Perfil
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Empresas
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
                {users.data.users.map((user) => {
                  const isMe = user.id === me?.id;
                  return (
                    <tr key={user.id}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-zinc-900">{user.name}</p>
                        <p className="text-zinc-500">{user.email}</p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {user.isAdmin ? 'Administrador' : 'RH'}
                      </td>
                      <td className="px-4 py-3 text-zinc-700">
                        {user.companies.length === 0
                          ? '—'
                          : user.companies
                              .map((company) =>
                                company.isActive
                                  ? company.name
                                  : `${company.name} (inativa)`,
                              )
                              .join(', ')}
                      </td>
                      <td className="px-4 py-3">
                        <UserStatusBadge status={user.status} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-2 whitespace-nowrap">
                          <Link
                            href={`/usuarios/${user.id}`}
                            aria-label={`Editar ${user.name}`}
                            className="rounded-md px-3 py-1.5 text-sm font-medium text-brand-700 hover:bg-brand-50"
                          >
                            Editar
                          </Link>
                          {user.status === 'pending' && (
                            <Button
                              variant="ghost"
                              aria-label={`Reenviar primeiro acesso para ${user.name}`}
                              loading={
                                resend.isPending &&
                                resend.variables?.id === user.id
                              }
                              // Um reenvio por vez: cada um invalida o link
                              // anterior.
                              disabled={resend.isPending}
                              onClick={() => resend.mutate(user)}
                            >
                              Reenviar acesso
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            aria-label={`${user.status === 'inactive' ? 'Ativar' : 'Desativar'} ${user.name}`}
                            // O admin não desativa a si mesmo (o server
                            // também recusa: 403).
                            disabled={isMe && user.status !== 'inactive'}
                            title={
                              isMe
                                ? 'Você não pode desativar o seu próprio usuário.'
                                : undefined
                            }
                            onClick={() => setPending({ kind: 'status', user })}
                          >
                            {user.status === 'inactive'
                              ? 'Ativar'
                              : 'Desativar'}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination
            page={users.data.page}
            perPage={users.data.perPage}
            total={users.data.total}
            onChange={(page) => navigate({ page: String(page) })}
          />
        </>
      )}

      <ConfirmDialog
        open={target !== undefined}
        title={deactivating ? 'Desativar usuário?' : 'Ativar usuário?'}
        confirmLabel={deactivating ? 'Desativar' : 'Ativar'}
        confirmVariant={deactivating ? 'danger' : 'primary'}
        loading={statusChange.isPending}
        onCancel={() => setPending(null)}
        onConfirm={() => target && statusChange.mutate(target)}
      >
        {target &&
          (deactivating ? (
            <p>
              {target.name} perde o acesso na hora: as sessões abertas são
              encerradas. Dá para ativar de novo depois.
            </p>
          ) : (
            <p>
              {target.name} volta a ter acesso. Se ainda não definiu a senha,
              recebe um novo link de primeiro acesso por e-mail.
            </p>
          ))}
      </ConfirmDialog>
    </div>
  );
}
