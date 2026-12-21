'use client';

import { Fragment, type ReactNode } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useMyCompanies } from '@/lib/active-company';
import { errorMessage } from '@/lib/errors';

/**
 * Páginas do RH, que pertencem à empresa ativa. Espera a empresa, avisa
 * quando o usuário não tem nenhuma e, ao trocar de empresa, monta a página do
 * zero: o estado de antes (um formulário preenchido com um registro, por
 * exemplo) era da empresa anterior. Isso vale também para as páginas que o
 * Next guarda escondidas (`<Activity>`) e mostra de novo ao voltar.
 */
export function CompanyScope({ children }: { children: ReactNode }) {
  const myCompanies = useMyCompanies();
  const activeCompanyId = myCompanies.data?.activeCompanyId;

  if (activeCompanyId === undefined) {
    if (myCompanies.isError) {
      return (
        <div className="flex max-w-md flex-col gap-4">
          <Alert tone="error">{errorMessage(myCompanies.error)}</Alert>
          <Button onClick={() => myCompanies.refetch()}>Tentar de novo</Button>
        </div>
      );
    }
    return <Spinner />;
  }

  if (activeCompanyId === null) {
    return (
      <Alert tone="info">
        Nenhuma empresa está vinculada ao seu usuário, então ainda não há
        admissões para você. Procure a TI.
      </Alert>
    );
  }

  return <Fragment key={activeCompanyId}>{children}</Fragment>;
}
