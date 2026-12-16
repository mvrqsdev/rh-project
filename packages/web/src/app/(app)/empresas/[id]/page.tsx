import type { Metadata } from 'next';
import { Suspense } from 'react';
import { EditCompany } from '@/components/companies/edit-company';
import { RequireAdmin } from '@/components/layout/require-admin';
import { Spinner } from '@/components/ui/spinner';

export const metadata: Metadata = { title: 'Editar empresa' };

export default function EditCompanyPage() {
  return (
    <RequireAdmin>
      {/* O id vem do useParams, que suspende numa rota dinâmica. */}
      <Suspense fallback={<Spinner />}>
        <EditCompany />
      </Suspense>
    </RequireAdmin>
  );
}
