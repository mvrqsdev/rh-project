'use client';

import type { ReactNode } from 'react';
import { Alert } from '@/components/ui/alert';
import { useSessionUser } from '@/lib/auth/session';

/**
 * Páginas de administração (TI). Só esconde a tela: quem protege os dados é o
 * server, que responde 403 para os demais. Fica dentro da AppShell, que já
 * carregou o usuário.
 */
export function RequireAdmin({ children }: { children: ReactNode }) {
  const { data: user } = useSessionUser();
  if (!user) return null;
  if (!user.isAdmin) {
    return (
      <Alert tone="error">
        Esta página é só para administradores. Se precisar dela, procure a TI.
      </Alert>
    );
  }
  return children;
}
