'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Spinner } from '@/components/ui/spinner';
import { ApiError } from '@/lib/api/client';
import { formatCnpj } from '@/lib/cnpj';
import { useCompany } from '@/lib/companies/queries';
import { errorMessage } from '@/lib/errors';
import { peekFlash } from '@/lib/flash';
import { CompanyForm } from './company-form';
import { CompanyStatusBadge } from './company-status';

/** Página de edição: carrega a empresa do `/empresas/[id]`. */
export function EditCompany() {
  const { id } = useParams<{ id: string }>();
  const company = useCompany(id);
  // Vindo do cadastro com a logo recusada: o aviso explica o que faltou.
  const [notice] = useState(peekFlash);

  if (company.isPending) return <Spinner />;
  if (company.isError) {
    const notFound =
      company.error instanceof ApiError &&
      (company.error.status === 404 || company.error.status === 400);
    return (
      <div className="flex flex-col items-start gap-3">
        <Alert tone="error">
          {notFound ? 'Empresa não encontrada.' : errorMessage(company.error)}
        </Alert>
        <Link
          href="/empresas"
          className="text-sm text-brand-700 hover:underline"
        >
          Voltar para as empresas
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold text-zinc-900">
            {company.data.name}
          </h1>
          <CompanyStatusBadge isActive={company.data.isActive} />
        </div>
        <p className="mt-1 text-sm text-zinc-600">
          CNPJ {formatCnpj(company.data.cnpj)}
        </p>
      </div>
      {notice && <Alert tone={notice.tone}>{notice.message}</Alert>}
      <CompanyForm key={company.data.id} company={company.data} />
    </div>
  );
}
