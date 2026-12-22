import type { MyCompaniesResponse } from '@rh/contracts';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MY_COMPANIES_KEY } from '@/lib/active-company';
import { ApiError } from '@/lib/api/client';
import { getMyCompanies } from '@/lib/api/me';
import { renderWithClient, uuid } from '@/test/utils';
import { CompanyScope } from './company-scope';

vi.mock('@/lib/api/me', () => ({
  getMyCompanies: vi.fn(),
  switchActiveCompany: vi.fn(),
}));

const acme = { id: uuid(), name: 'Acme', logoUrl: null };
const merya = { id: uuid(), name: 'Mérya', logoUrl: null };

function companies(activeCompanyId: string | null): MyCompaniesResponse {
  return {
    companies: activeCompanyId ? [acme, merya] : [],
    activeCompanyId,
  };
}

/** Uma página com estado: um rascunho copiado do registro aberto. */
function Draft() {
  const [draft, setDraft] = useState('');
  return (
    <input
      aria-label="Nome"
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
    />
  );
}

afterEach(() => {
  vi.clearAllMocks();
});

describe('CompanyScope', () => {
  it('espera a empresa e mostra a página', async () => {
    vi.mocked(getMyCompanies).mockResolvedValue(companies(acme.id));
    renderWithClient(<CompanyScope>página do RH</CompanyScope>);

    expect(screen.getByRole('status')).toHaveTextContent('Carregando');
    expect(await screen.findByText('página do RH')).toBeInTheDocument();
  });

  it('sem empresa, avisa para procurar a TI em vez da página', async () => {
    vi.mocked(getMyCompanies).mockResolvedValue(companies(null));
    renderWithClient(<CompanyScope>página do RH</CompanyScope>);

    expect(
      await screen.findByText(/Nenhuma empresa está vinculada ao seu usuário/),
    ).toHaveRole('status');
    expect(screen.queryByText('página do RH')).not.toBeInTheDocument();
  });

  it('trocando de empresa, a página recomeça sem o estado da anterior', async () => {
    vi.mocked(getMyCompanies).mockResolvedValue(companies(acme.id));
    const { client } = renderWithClient(
      <CompanyScope>
        <Draft />
      </CompanyScope>,
    );
    await userEvent.type(await screen.findByLabelText('Nome'), 'Bruno');

    act(() => client.setQueryData(MY_COMPANIES_KEY, companies(merya.id)));

    await waitFor(() => expect(screen.getByLabelText('Nome')).toHaveValue(''));
  });

  it('sem conseguir carregar a empresa, deixa tentar de novo', async () => {
    vi.mocked(getMyCompanies)
      .mockRejectedValueOnce(new ApiError(0, 'Sem conexão.'))
      .mockResolvedValueOnce(companies(acme.id));
    renderWithClient(<CompanyScope>página do RH</CompanyScope>);

    expect(await screen.findByRole('alert')).toHaveTextContent('Sem conexão.');
    await userEvent.click(
      screen.getByRole('button', { name: 'Tentar de novo' }),
    );

    expect(await screen.findByText('página do RH')).toBeInTheDocument();
  });
});
