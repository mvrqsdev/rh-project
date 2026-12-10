'use client';

import { useSessionUser } from '@/lib/auth/session';

/** Início: por enquanto, só a saudação. O painel entra na #45. */
export function Welcome() {
  const { data: user } = useSessionUser();
  const firstName = user?.name.split(' ')[0];

  return (
    <h1 className="text-2xl font-semibold text-zinc-900">
      {firstName ? `Olá, ${firstName}!` : 'Olá!'}
    </h1>
  );
}
