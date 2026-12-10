'use client';

import type { ReactNode } from 'react';
import { Alert } from '@/components/ui/alert';
import { Spinner } from '@/components/ui/spinner';
import { useSessionUser } from '@/lib/auth/session';

/**
 * Páginas de administração (TI). Só esconde a tela: quem protege os dados é o
 * server, que responde 403 para os demais. Enquanto a sessão carrega, mostra
 * o spinner (a AppShell já renderiza a página nesse meio-tempo).
 */
export function RequireAdmin({ children }: { children: ReactNode }) {
  const { data: user } = useSessionUser();
  if (!user) return <Spinner />;
  if (!user.isAdmin) {
    return (
      <Alert tone="error">
        Esta página é só para administradores. Se precisar dela, procure a TI.
      </Alert>
    );
  }
  return children;
}
