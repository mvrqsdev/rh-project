'use client';

import type { CompanyDTO, UserCompanyDTO } from '@rh/contracts';
import { useId, useState } from 'react';
import { CompanyLogo } from '@/components/ui/company-logo';

export interface CompanyPickerProps {
  /** Todas as empresas cadastradas. */
  companies: CompanyDTO[];
  /** Vínculos que o usuário já tem (podem incluir empresas desativadas). */
  linked: UserCompanyDTO[];
  value: string[];
  onChange: (ids: string[]) => void;
  error?: string;
}

interface Option {
  id: string;
  name: string;
  logoUrl: string | null;
  isActive: boolean;
}

/**
 * Seleção múltipla das empresas do usuário. Oferece só as ativas; um vínculo
 * antigo com uma empresa que foi desativada continua na lista (marcado como
 * inativa) até ser desmarcado, e aí não volta.
 */
export function CompanyPicker({
  companies,
  linked,
  value,
  onChange,
  error,
}: CompanyPickerProps) {
  const [filter, setFilter] = useState('');
  const labelId = useId();
  const errorId = useId();

  const byId = new Map<string, Option>();
  for (const company of companies) {
    if (company.isActive) byId.set(company.id, company);
  }
  for (const company of linked) {
    if (!company.isActive && value.includes(company.id)) {
      const full = companies.find((c) => c.id === company.id);
      byId.set(company.id, {
        id: company.id,
        name: company.name,
        logoUrl: full?.logoUrl ?? null,
        isActive: false,
      });
    }
  }
  const options = [...byId.values()].sort((a, b) =>
    a.name.localeCompare(b.name, 'pt-BR'),
  );
  const normalized = filter.trim().toLocaleLowerCase('pt-BR');
  const visible = normalized
    ? options.filter((option) =>
        option.name.toLocaleLowerCase('pt-BR').includes(normalized),
      )
    : options;

  function toggle(id: string, checked: boolean) {
    onChange(checked ? [...value, id] : value.filter((item) => item !== id));
  }

  return (
    <fieldset
      aria-labelledby={labelId}
      aria-describedby={error ? errorId : undefined}
      className="flex flex-col gap-2"
    >
      <legend id={labelId} className="text-sm font-medium text-zinc-800">
        Empresas vinculadas
      </legend>
      <p className="text-xs text-zinc-500">
        O usuário acessa só as empresas marcadas. {value.length} selecionada
        {value.length === 1 ? '' : 's'}.
      </p>
      {options.length > 6 && (
        <input
          type="search"
          aria-label="Filtrar empresas"
          placeholder="Filtrar empresas"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          // Dentro do formulário do usuário: Enter aqui não pode enviá-lo.
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.preventDefault();
          }}
          className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm"
        />
      )}
      {options.length === 0 ? (
        <p className="text-sm text-zinc-600">
          Nenhuma empresa ativa cadastrada.
        </p>
      ) : (
        <ul className="flex max-h-72 flex-col overflow-y-auto rounded-md border border-zinc-200 bg-white">
          {visible.map((option) => (
            <li
              key={option.id}
              className="border-b border-zinc-100 last:border-0"
            >
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-zinc-50">
                <input
                  type="checkbox"
                  checked={value.includes(option.id)}
                  onChange={(event) => toggle(option.id, event.target.checked)}
                  className="size-4 accent-brand-600"
                />
                <CompanyLogo name={option.name} logoUrl={option.logoUrl} />
                <span className="text-zinc-900">
                  {option.name}
                  {!option.isActive && (
                    <span className="text-zinc-500"> (inativa)</span>
                  )}
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p id={errorId} className="text-xs text-red-600">
          {error}
        </p>
      )}
    </fieldset>
  );
}
