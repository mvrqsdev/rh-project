'use client';

import type { MyCompany } from '@rh/contracts';
import {
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { CompanyLogo } from '@/components/ui/company-logo';
import { useMyCompanies, useSwitchCompany } from '@/lib/active-company';
import { errorMessage } from '@/lib/errors';

export interface CompanySwitchProps {
  /** Depois de trocar de empresa (no celular, fecha o menu). */
  onSwitch?: () => void;
}

/**
 * O seletor de empresas no topo da sidebar: a empresa ativa e, com mais de
 * uma, a lista para trocar. Sem empresa disponível, não aparece (o início
 * avisa o RH para procurar a TI). O que acontece com a tela ao trocar fica
 * no `useFollowActiveCompany`, na AppShell.
 */
export function CompanySwitch({ onSwitch }: CompanySwitchProps) {
  const myCompanies = useMyCompanies();
  const switchCompany = useSwitchCompany();
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const dismissError = useRef<HTMLButtonElement>(null);
  const captionId = useId();
  const listId = useId();

  // Clicar fora fecha a lista.
  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  // Um erro na troca leva o foco ao aviso: o item clicado pode ter saído da
  // lista (403), e o leitor de tela lê o aviso.
  useEffect(() => {
    if (switchCompany.isError) dismissError.current?.focus();
  }, [switchCompany.isError]);

  const { data } = myCompanies;
  if (!data) {
    if (myCompanies.isError) {
      return (
        <Section captionId={captionId}>
          <p className="px-3 text-xs text-red-700">
            Não foi possível carregar as empresas.
          </p>
          <Button variant="ghost" onClick={() => myCompanies.refetch()}>
            Tentar de novo
          </Button>
        </Section>
      );
    }
    return <div aria-hidden className="h-14 rounded-md bg-zinc-100" />;
  }

  const active = data.companies.find(
    (company) => company.id === data.activeCompanyId,
  );
  if (!active) return null;

  // O erro da troca aparece também quando a lista encolhe para uma empresa
  // só (a escolhida saiu da lista: 403), até o usuário fechar o aviso.
  const switchError = switchCompany.isError && (
    <div className="flex flex-col gap-2">
      <Alert tone="error">{errorMessage(switchCompany.error)}</Alert>
      <Button
        ref={dismissError}
        variant="ghost"
        onClick={() => {
          switchCompany.reset();
          toggle.current?.focus();
        }}
      >
        Fechar aviso
      </Button>
    </div>
  );

  if (data.companies.length === 1) {
    return (
      <Section captionId={captionId}>
        <div className="px-3 py-2">
          <CompanyName company={active} />
        </div>
        {switchError}
      </Section>
    );
  }

  function close() {
    setOpen(false);
    toggle.current?.focus();
  }

  async function choose(companyId: string) {
    if (switchCompany.isPending) return;
    if (companyId === active?.id) {
      close();
      return;
    }
    try {
      await switchCompany.mutateAsync(companyId);
      close();
      onSwitch?.();
    } catch {
      // O aviso aparece abaixo e recebe o foco; a lista já foi buscada de novo.
      setOpen(false);
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape' && open) {
      event.stopPropagation();
      close();
    }
  }

  // Saindo com Tab, a lista fecha: aberta, ela cobriria o menu logo abaixo.
  function onBlur(event: FocusEvent) {
    const next = event.relatedTarget;
    if (next instanceof Node && container.current?.contains(next)) return;
    if (next === null) return; // clique fora: o pointerdown já cuida
    setOpen(false);
  }

  return (
    <Section captionId={captionId}>
      <div
        ref={container}
        className="relative"
        onKeyDown={onKeyDown}
        onBlur={onBlur}
      >
        <button
          ref={toggle}
          type="button"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          onClick={() => {
            switchCompany.reset();
            setOpen((value) => !value);
          }}
          className="flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        >
          <CompanyName company={active} />
          <span className="sr-only">, trocar de empresa</span>
          <span aria-hidden className="text-xs text-zinc-500">
            {open ? '▲' : '▼'}
          </span>
        </button>
        {open && (
          <ul
            id={listId}
            aria-label="Empresas"
            aria-busy={switchCompany.isPending || undefined}
            className="absolute inset-x-0 top-full z-10 mt-1 flex max-h-80 flex-col gap-1 overflow-y-auto rounded-md border border-zinc-200 bg-white p-1 shadow-lg"
          >
            {data.companies.map((company) => {
              const current = company.id === active.id;
              const switching =
                switchCompany.isPending &&
                switchCompany.variables === company.id;
              return (
                <li key={company.id}>
                  {/* aria-disabled, não disabled: desabilitar o botão com o
                      foco jogaria o foco para fora da lista. */}
                  <button
                    type="button"
                    aria-current={current || undefined}
                    aria-disabled={switchCompany.isPending || undefined}
                    onClick={() => choose(company.id)}
                    className={`flex w-full items-center justify-between gap-2 rounded px-2 py-2 text-left aria-disabled:cursor-not-allowed ${
                      current ? 'bg-brand-50' : 'hover:bg-zinc-100'
                    }`}
                  >
                    <CompanyName company={company} />
                    {current && (
                      <span aria-hidden className="text-brand-700">
                        ✓
                      </span>
                    )}
                    {switching && (
                      <span
                        aria-hidden
                        className="size-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent text-zinc-500"
                      />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {switchError}
    </Section>
  );
}

function Section({
  captionId,
  children,
}: {
  captionId: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={captionId} className="flex flex-col gap-2">
      <h2
        id={captionId}
        className="px-3 text-xs font-semibold uppercase tracking-wide text-zinc-500"
      >
        Empresa
      </h2>
      {children}
    </section>
  );
}

function CompanyName({ company }: { company: MyCompany }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <CompanyLogo name={company.name} logoUrl={company.logoUrl} size="md" />
      <span className="truncate text-sm font-medium text-zinc-900">
        {company.name}
      </span>
    </span>
  );
}
