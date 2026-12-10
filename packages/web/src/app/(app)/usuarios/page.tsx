import type { Metadata } from 'next';
import { Suspense } from 'react';
import { RequireAdmin } from '@/components/layout/require-admin';
import { Spinner } from '@/components/ui/spinner';
import { UsersList } from '@/components/users/users-list';

export const metadata: Metadata = { title: 'Usuários' };

export default function UsersPage() {
  return (
    <RequireAdmin>
      {/* A lista lê os filtros da URL (useSearchParams). */}
      <Suspense fallback={<Spinner />}>
        <UsersList />
      </Suspense>
    </RequireAdmin>
  );
}
