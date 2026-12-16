import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CompaniesList } from '@/components/companies/companies-list';
import { RequireAdmin } from '@/components/layout/require-admin';
import { Spinner } from '@/components/ui/spinner';

export const metadata: Metadata = { title: 'Empresas' };

export default function CompaniesPage() {
  return (
    <RequireAdmin>
      {/* A lista lê os filtros da URL (useSearchParams). */}
      <Suspense fallback={<Spinner />}>
        <CompaniesList />
      </Suspense>
    </RequireAdmin>
  );
}
