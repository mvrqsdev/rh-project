'use client';

import type { AuthUser } from '@rh/contracts';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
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

function NavLinks({ items, pathname }: { items: NavItem[]; pathname: string }) {
  return (
    <ul className="flex flex-col gap-1">
      {items.map((item) => {
        const current = isCurrent(pathname, item.href);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={current ? 'page' : undefined}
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

export function Sidebar({ user }: { user: AuthUser }) {
  const pathname = usePathname();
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
        <NavLinks items={MAIN_NAV} pathname={pathname} />
        {user.isAdmin && (
          <section aria-labelledby="admin-nav" className="flex flex-col gap-2">
            <h2
              id="admin-nav"
              className="px-3 text-xs font-semibold uppercase tracking-wide text-zinc-500"
            >
              Administração
            </h2>
            <NavLinks items={ADMIN_NAV} pathname={pathname} />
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
