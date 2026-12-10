'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Alert } from '@/components/ui/alert';
import { Spinner } from '@/components/ui/spinner';
import { ApiError } from '@/lib/api/client';
import { errorMessage } from '@/lib/errors';
import { useUser } from '@/lib/users/queries';
import { UserForm } from './user-form';
import { UserStatusBadge } from './user-status';

/** Página de edição: carrega o usuário do `/usuarios/[id]`. */
export function EditUser() {
  const { id } = useParams<{ id: string }>();
  const user = useUser(id);

  if (user.isPending) return <Spinner />;
  if (user.isError) {
    const notFound =
      user.error instanceof ApiError &&
      (user.error.status === 404 || user.error.status === 400);
    return (
      <div className="flex flex-col items-start gap-3">
        <Alert tone="error">
          {notFound ? 'Usuário não encontrado.' : errorMessage(user.error)}
        </Alert>
        <Link
          href="/usuarios"
          className="text-sm text-brand-700 hover:underline"
        >
          Voltar para os usuários
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold text-zinc-900">
          {user.data.name}
        </h1>
        <UserStatusBadge status={user.data.status} />
      </div>
      {/* key: um usuário recarregado do server recomeça o formulário. */}
      <UserForm key={user.data.updatedAt ?? user.data.id} user={user.data} />
    </div>
  );
}
