import type { Metadata } from 'next';
import { Suspense } from 'react';
import { RequireAdmin } from '@/components/layout/require-admin';
import { Spinner } from '@/components/ui/spinner';
import { EditUser } from '@/components/users/edit-user';

export const metadata: Metadata = { title: 'Editar usuário' };

export default function EditUserPage() {
  return (
    <RequireAdmin>
      {/* O id vem do useParams, que suspende numa rota dinâmica. */}
      <Suspense fallback={<Spinner />}>
        <EditUser />
      </Suspense>
    </RequireAdmin>
  );
}
