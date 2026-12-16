import type { Metadata } from 'next';
import { CompanyForm } from '@/components/companies/company-form';
import { RequireAdmin } from '@/components/layout/require-admin';

export const metadata: Metadata = { title: 'Nova empresa' };

export default function NewCompanyPage() {
  return (
    <RequireAdmin>
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="text-2xl font-semibold text-zinc-900">Nova empresa</h1>
          <p className="mt-1 text-sm text-zinc-600">
            A empresa começa ativa. Depois, vincule a ela os usuários do RH em
            Usuários.
          </p>
        </div>
        <CompanyForm />
      </div>
    </RequireAdmin>
  );
}
