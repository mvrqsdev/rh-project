'use client';

import { type ReactNode, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useFollowActiveCompany } from '@/lib/active-company';
import { ApiError } from '@/lib/api/client';
import { useSessionUser } from '@/lib/auth/session';
import { errorMessage } from '@/lib/errors';
import { Sidebar } from './sidebar';

/**
 * Layout das páginas logadas: sidebar à esquerda e o conteúdo ao lado.
 *
 * A página aparece já enquanto o usuário carrega; só a sidebar espera. Assim
 * o Next renderiza a página no servidor (com Cache Components, uma página
 * trocada por um spinner é um segmento "descartado", que ele não valida) e
 * cada página decide o que mostrar até a sessão chegar.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const session = useSessionUser();
  // Acompanha a troca de empresa (cache e redirect) em qualquer estado da
  // tela, não só com a sidebar montada.
  useFollowActiveCompany();
  // No celular, o menu abre pelo botão e fecha ao escolher uma página.
  const [menuOpen, setMenuOpen] = useState(false);

  if (session.isError) {
    // 401: o cliente da API já está levando para o login.
    if (session.error instanceof ApiError && session.error.status === 401) {
      return (
        <div className="flex flex-1 items-center justify-center">
          <Spinner label="Sua sessão terminou. Indo para o login…" />
        </div>
      );
    }
    return (
      <div className="mx-auto flex max-w-md flex-1 flex-col justify-center gap-4 p-6">
        <Alert tone="error">{errorMessage(session.error)}</Alert>
        <Button onClick={() => session.refetch()}>Tentar de novo</Button>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-1 flex-col md:flex-row">
      <header className="flex items-center justify-between border-b border-zinc-200 bg-white px-4 py-3 md:hidden">
        <span className="font-semibold text-zinc-900">RH Admissões</span>
        <Button
          variant="ghost"
          aria-expanded={menuOpen}
          aria-controls="app-sidebar"
          onClick={() => setMenuOpen((open) => !open)}
        >
          Menu
        </Button>
      </header>
      <aside
        id="app-sidebar"
        className={`${menuOpen ? 'block' : 'hidden'} border-b border-zinc-200 bg-white md:sticky md:top-0 md:block md:h-screen md:w-64 md:shrink-0 md:border-r md:border-b-0`}
      >
        {session.data ? (
          <Sidebar user={session.data} onNavigate={() => setMenuOpen(false)} />
        ) : (
          <div className="p-4">
            <Spinner />
          </div>
        )}
      </aside>
      <main className="flex-1 p-6 md:p-8">{children}</main>
    </div>
  );
}
