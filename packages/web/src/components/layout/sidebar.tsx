'use client';

import type { AuthUser } from '@rh/contracts';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Suspense, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useSignOut } from '@/lib/auth/session';

interface NavItem {
  href: string;
  label: string;
}

const MAIN_NAV: NavItem[] = [{ href: '/', label: 'Início' }];

/** Só para administradores (TI). O server também recusa os demais (403). */
const ADMIN_NAV: NavItem[] = [
  { href: '/empresas', label: 'Empresas' },
  { href: '/usuarios', label: 'Usuários' },
];

function isCurrent(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

interface NavLinksProps {
  items: NavItem[];
  /** Ao clicar num link (no celular, fecha o menu). */
  onNavigate?: () => void;
}

/**
 * Os links, com a página atual marcada. O `usePathname` suspende em rotas
 * dinâmicas (`/usuarios/[id]`) com Cache Components: o Suspense deixa o
 * resto do layout fora disso, e o fallback mostra os links sem a marcação.
 */
function NavLinks(props: NavLinksProps) {
  return (
    <Suspense fallback={<LinkList {...props} pathname={null} />}>
      <CurrentNavLinks {...props} />
    </Suspense>
  );
}

function CurrentNavLinks(props: NavLinksProps) {
  return <LinkList {...props} pathname={usePathname()} />;
}

function LinkList({
  items,
  onNavigate,
  pathname,
}: NavLinksProps & { pathname: string | null }) {
  return (
    <ul className="flex flex-col gap-1">
      {items.map((item) => {
        const current = pathname !== null && isCurrent(pathname, item.href);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={current ? 'page' : undefined}
              onClick={onNavigate}
              className={`block rounded-md px-3 py-2 text-sm font-medium ${
                current
                  ? 'bg-brand-50 text-brand-700'
                  : 'text-zinc-700 hover:bg-zinc-100'
              }`}
            >
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export interface SidebarProps {
  user: AuthUser;
  /** Ao clicar num link do menu. */
  onNavigate?: () => void;
}

export function Sidebar({ user, onNavigate }: SidebarProps) {
  const signOut = useSignOut();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
    } catch {
      // O useSignOut já mandou para o login mesmo com erro de rede.
    }
  }

  return (
    <div className="flex h-full flex-col gap-6 p-4">
      <p className="px-3 text-lg font-semibold text-zinc-900">RH Admissões</p>

      {/* Espaço reservado para o seletor de empresas (CompanySwitch, #27). */}
      <div data-slot="company-switch" />

      <nav aria-label="Menu principal" className="flex flex-col gap-6">
        <NavLinks items={MAIN_NAV} onNavigate={onNavigate} />
        {user.isAdmin && (
          <section aria-labelledby="admin-nav" className="flex flex-col gap-2">
            <h2
              id="admin-nav"
              className="px-3 text-xs font-semibold uppercase tracking-wide text-zinc-500"
            >
              Administração
            </h2>
            <NavLinks items={ADMIN_NAV} onNavigate={onNavigate} />
          </section>
        )}
      </nav>

      <div className="mt-auto flex flex-col gap-3 border-t border-zinc-200 pt-4">
        <div className="px-3">
          <p className="truncate text-sm font-medium text-zinc-900">
            {user.name}
          </p>
          <p className="truncate text-xs text-zinc-500">{user.email}</p>
        </div>
        <Button
          variant="secondary"
          loading={signingOut}
          onClick={handleSignOut}
        >
          Sair
        </Button>
      </div>
    </div>
  );
}
