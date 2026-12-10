'use client';

import { Alert } from '@/components/ui/alert';
import { useSessionUser } from '@/lib/auth/session';

/** Início: a saudação e, para o RH sem empresa, o aviso. O painel entra na #45. */
export function Welcome() {
  const { data: user } = useSessionUser();
  const firstName = user?.name.split(' ')[0];

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold text-zinc-900">
        {firstName ? `Olá, ${firstName}!` : 'Olá!'}
      </h1>
      {user && !user.isAdmin && user.companies.length === 0 && (
        <Alert tone="info">
          Nenhuma empresa está vinculada ao seu usuário, então ainda não há
          admissões para você. Procure a TI.
        </Alert>
      )}
    </div>
  );
}
