'use client';

import { usePathname } from 'next/navigation';
import { type ReactNode, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { ApiError } from '@/lib/api/client';
import { useSessionUser } from '@/lib/auth/session';
import { errorMessage } from '@/lib/errors';
import { Sidebar } from './sidebar';

/** Layout das páginas logadas: sidebar à esquerda e o conteúdo ao lado. */
export function AppShell({ children }: { children: ReactNode }) {
  const session = useSessionUser();
  const pathname = usePathname();
  // No celular, o menu abre só na página em que foi aberto: trocar de
  // página o fecha.
  const [menuOpenAt, setMenuOpenAt] = useState<string | null>(null);
  const menuOpen = menuOpenAt === pathname;

  if (session.isPending) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Spinner />
      </div>
    );
  }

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
          onClick={() => setMenuOpenAt(menuOpen ? null : pathname)}
        >
          Menu
        </Button>
      </header>
      <aside
        id="app-sidebar"
        className={`${menuOpen ? 'block' : 'hidden'} border-b border-zinc-200 bg-white md:sticky md:top-0 md:block md:h-screen md:w-64 md:shrink-0 md:border-r md:border-b-0`}
      >
        <Sidebar user={session.data} />
      </aside>
      <main className="flex-1 p-6 md:p-8">{children}</main>
    </div>
  );
}
