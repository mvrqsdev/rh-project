import type { MyCompaniesResponse } from '@rh/contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/client';
import { getMyCompanies, switchActiveCompany } from '@/lib/api/me';
import { renderWithClient, uuid } from '@/test/utils';
import { CompanySwitch } from './company-switch';

const router = vi.hoisted(() => ({ replace: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('@/lib/api/me', () => ({
  getMyCompanies: vi.fn(),
  switchActiveCompany: vi.fn(),
}));

const acme = {
  id: uuid(),
  name: 'Acme Indústria',
  logoUrl: 'https://storage.test/acme.png',
};
const merya = { id: uuid(), name: 'Mérya', logoUrl: null };

function companies(
  activeCompanyId: string | null,
  list = [acme, merya],
): MyCompaniesResponse {
  return { companies: list, activeCompanyId };
}

afterEach(() => {
  vi.clearAllMocks();
});

describe('CompanySwitch', () => {
  it('mostra a empresa ativa com a logo, e a lista para trocar', async () => {
    vi.mocked(getMyCompanies).mockResolvedValue(companies(acme.id));
    const { container } = renderWithClient(<CompanySwitch />);

    const toggle = await screen.findByRole('button', {
      name: 'Acme Indústria, trocar de empresa',
    });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(container.querySelector('img')).toHaveAttribute('src', acme.logoUrl);

    await userEvent.click(toggle);

    const list = screen.getByRole('list', { name: 'Empresas' });
    const options = within(list).getAllByRole('button');
    expect(options[0]).toHaveAccessibleName('Acme Indústria');
    expect(options[1]).toHaveAccessibleName('Mérya');
    expect(options[0]).toHaveAttribute('aria-current', 'true');
    expect(options[1]).not.toHaveAttribute('aria-current');
  });

  it('troca de empresa: mostra a nova, fecha a lista e avisa', async () => {
    vi.mocked(getMyCompanies).mockResolvedValue(companies(acme.id));
    vi.mocked(switchActiveCompany).mockResolvedValue(companies(merya.id));
    const onSwitch = vi.fn();
    renderWithClient(<CompanySwitch onSwitch={onSwitch} />);

    await userEvent.click(
      await screen.findByRole('button', { name: /trocar de empresa/ }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Mérya' }));

    const toggle = await screen.findByRole('button', {
      name: 'Mérya, trocar de empresa',
    });
    expect(switchActiveCompany).toHaveBeenCalledWith(merya.id);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveFocus();
    expect(onSwitch).toHaveBeenCalledTimes(1);
  });

  it('escolher a empresa que já está ativa só fecha a lista', async () => {
    vi.mocked(getMyCompanies).mockResolvedValue(companies(acme.id));
    renderWithClient(<CompanySwitch />);

    await userEvent.click(
      await screen.findByRole('button', { name: /trocar de empresa/ }),
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Acme Indústria' }),
    );

    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    expect(switchActiveCompany).not.toHaveBeenCalled();
  });

  it('empresa que saiu da lista: avisa e mostra a lista atualizada, sem tela de erro', async () => {
    vi.mocked(getMyCompanies)
      .mockResolvedValueOnce(companies(acme.id))
      .mockResolvedValue(companies(acme.id, [acme]));
    vi.mocked(switchActiveCompany).mockRejectedValue(
      new ApiError(
        403,
        'Você não tem acesso a esta empresa, ou ela está desativada.',
      ),
    );
    renderWithClient(<CompanySwitch />);

    await userEvent.click(
      await screen.findByRole('button', { name: /trocar de empresa/ }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Mérya' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Você não tem acesso a esta empresa, ou ela está desativada.',
    );
    // Sobrou só uma empresa: o seletor vira só o nome, sem a lista.
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: /trocar de empresa/ }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByText('Acme Indústria')).toBeInTheDocument();
    // O foco vai para o aviso (o item clicado saiu da lista), que fecha.
    const dismiss = screen.getByRole('button', { name: 'Fechar aviso' });
    expect(dismiss).toHaveFocus();
    await userEvent.click(dismiss);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('fecha a lista com Esc (voltando o foco) e clicando fora', async () => {
    vi.mocked(getMyCompanies).mockResolvedValue(companies(acme.id));
    renderWithClient(
      <>
        <CompanySwitch />
        <p>fora</p>
      </>,
    );
    const toggle = await screen.findByRole('button', {
      name: /trocar de empresa/,
    });

    await userEvent.click(toggle);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    expect(toggle).toHaveFocus();

    await userEvent.click(toggle);
    await userEvent.click(screen.getByText('fora'));
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('saindo com Tab, a lista fecha', async () => {
    vi.mocked(getMyCompanies).mockResolvedValue(companies(acme.id));
    renderWithClient(
      <>
        <CompanySwitch />
        <button type="button">Depois</button>
      </>,
    );
    await userEvent.click(
      await screen.findByRole('button', { name: /trocar de empresa/ }),
    );

    await userEvent.tab(); // Acme
    await userEvent.tab(); // Mérya
    expect(screen.getByRole('list')).toBeInTheDocument();
    await userEvent.tab(); // Depois

    expect(screen.getByRole('button', { name: 'Depois' })).toHaveFocus();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('durante a troca, os itens não trocam de novo e o foco fica na lista', async () => {
    vi.mocked(getMyCompanies).mockResolvedValue(companies(acme.id));
    vi.mocked(switchActiveCompany).mockReturnValue(new Promise(() => {}));
    renderWithClient(<CompanySwitch />);
    await userEvent.click(
      await screen.findByRole('button', { name: /trocar de empresa/ }),
    );

    const option = screen.getByRole('button', { name: 'Mérya' });
    await userEvent.click(option);
    await userEvent.click(option);

    expect(option).toHaveAttribute('aria-disabled', 'true');
    expect(option).toHaveFocus();
    expect(switchActiveCompany).toHaveBeenCalledTimes(1);
  });

  it('com uma empresa só, mostra o nome sem a lista', async () => {
    vi.mocked(getMyCompanies).mockResolvedValue(companies(merya.id, [merya]));
    renderWithClient(<CompanySwitch />);

    const section = await screen.findByRole('region', { name: 'Empresa' });
    expect(section).toHaveTextContent('Mérya');
    expect(within(section).queryByRole('button')).not.toBeInTheDocument();
  });

  it('sem empresa disponível, não aparece', async () => {
    vi.mocked(getMyCompanies).mockResolvedValue(companies(null, []));
    const { container } = renderWithClient(<CompanySwitch />);

    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it('sem conseguir carregar, deixa tentar de novo', async () => {
    vi.mocked(getMyCompanies)
      .mockRejectedValueOnce(new ApiError(0, 'Sem conexão.'))
      .mockResolvedValueOnce(companies(acme.id));
    renderWithClient(<CompanySwitch />);

    await userEvent.click(
      await screen.findByRole('button', { name: 'Tentar de novo' }),
    );

    expect(
      await screen.findByRole('button', { name: /trocar de empresa/ }),
    ).toBeInTheDocument();
  });
});
