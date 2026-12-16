import type { CompanyDTO } from '@rh/contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/client';
import { changeCompanyStatus, listCompanies } from '@/lib/api/companies';
import { clearFlash, setFlash } from '@/lib/flash';
import { makeAuthUser, makeCompany, renderWithClient } from '@/test/utils';
import { CompaniesList } from './companies-list';

const navigation = vi.hoisted(() => ({
  replace: vi.fn(),
  searchParams: new URLSearchParams(),
  // Muda a cada navegação nova até a página (push ou replace).
  bfcacheId: 'nav-1',
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    replace: navigation.replace,
    bfcacheId: navigation.bfcacheId,
  }),
  useSearchParams: () => navigation.searchParams,
}));
vi.mock('@/lib/api/companies', () => ({
  listCompanies: vi.fn(),
  changeCompanyStatus: vi.fn(),
}));

const me = makeAuthUser();
const merya = makeCompany({
  name: 'Mérya',
  cnpj: '11222333000181',
  logoUrl: 'https://s3.test/merya.png',
});
const alfa = makeCompany({
  name: 'Alfa Serviços',
  cnpj: '12ABC34501DE35',
  isActive: false,
});

function respondWith(companies: CompanyDTO[] = [alfa, merya], total?: number) {
  vi.mocked(listCompanies).mockResolvedValue({
    companies,
    total: total ?? companies.length,
    page: 1,
    perPage: 20,
  });
}

function row(name: string): HTMLElement {
  return screen.getByRole('row', { name: new RegExp(name) });
}

beforeEach(() => {
  clearFlash();
  navigation.searchParams = new URLSearchParams();
  navigation.bfcacheId = 'nav-1';
  respondWith();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('CompaniesList', () => {
  it('mostra logo, nome, CNPJ formatado e status', async () => {
    renderWithClient(<CompaniesList />, { session: me });

    await screen.findByText('Mérya');
    const meryaRow = row('Mérya');
    expect(within(meryaRow).getByText('11.222.333/0001-81')).toBeVisible();
    expect(within(meryaRow).getByText('Ativa')).toBeVisible();
    expect(meryaRow.querySelector('img')).toHaveAttribute(
      'src',
      'https://s3.test/merya.png',
    );
    const alfaRow = row('Alfa Serviços');
    expect(within(alfaRow).getByText('12.ABC.345/01DE-35')).toBeVisible();
    expect(within(alfaRow).getByText('Inativa')).toBeVisible();
    // Sem logo, as iniciais.
    expect(within(alfaRow).getByText('AS')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Editar Mérya' })).toHaveAttribute(
      'href',
      `/empresas/${merya.id}`,
    );
  });

  it('lê os filtros da URL e troca pelos campos, voltando à página 1', async () => {
    navigation.searchParams = new URLSearchParams(
      'name=mer&status=active&page=3',
    );
    renderWithClient(<CompaniesList />, { session: me });

    await screen.findByText('Mérya');
    expect(listCompanies).toHaveBeenCalledWith(
      { page: 3, perPage: 20, name: 'mer', status: 'active' },
      expect.anything(),
    );
    expect(screen.getByLabelText('Nome')).toHaveValue('mer');

    await userEvent.selectOptions(screen.getByLabelText('Status'), '');
    expect(navigation.replace).toHaveBeenLastCalledWith('/empresas?name=mer');

    const search = screen.getByLabelText('Nome');
    await userEvent.clear(search);
    await userEvent.type(search, ' alfa {Enter}');
    expect(navigation.replace).toHaveBeenLastCalledWith(
      '/empresas?name=alfa&status=active',
    );
  });

  it('ignora filtros inválidos na URL', async () => {
    navigation.searchParams = new URLSearchParams('status=todas&page=abc');
    renderWithClient(<CompaniesList />, { session: me });

    await screen.findByText('Mérya');
    expect(listCompanies).toHaveBeenCalledWith(
      { page: 1, perPage: 20, name: undefined, status: undefined },
      expect.anything(),
    );
  });

  it('pagina pela navegação', async () => {
    respondWith([merya], 45);
    renderWithClient(<CompaniesList />, { session: me });

    await userEvent.click(
      await screen.findByRole('button', { name: /Próxima/ }),
    );

    expect(navigation.replace).toHaveBeenCalledWith('/empresas?page=2');
  });

  it('desativa com confirmação e atualiza a lista', async () => {
    vi.mocked(changeCompanyStatus).mockResolvedValue({
      ...merya,
      isActive: false,
    });
    renderWithClient(<CompaniesList />, { session: me });

    await userEvent.click(
      await screen.findByRole('button', { name: 'Desativar Mérya' }),
    );
    const dialog = screen.getByRole('alertdialog', {
      name: 'Desativar empresa?',
    });
    expect(dialog).toHaveTextContent('Mérya deixa de aparecer para o RH');
    respondWith([alfa, { ...merya, isActive: false }]);
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Desativar' }),
    );

    expect(changeCompanyStatus).toHaveBeenCalledWith(merya.id, false);
    expect(await screen.findByText('Mérya foi desativada.')).toBeVisible();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    await waitFor(() =>
      expect(within(row('Mérya')).getByText('Inativa')).toBeVisible(),
    );
  });

  it('ativa uma inativa', async () => {
    vi.mocked(changeCompanyStatus).mockResolvedValue({
      ...alfa,
      isActive: true,
    });
    renderWithClient(<CompaniesList />, { session: me });

    await userEvent.click(
      await screen.findByRole('button', { name: 'Ativar Alfa Serviços' }),
    );
    const dialog = screen.getByRole('alertdialog', {
      name: 'Ativar empresa?',
    });
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Ativar' }),
    );

    expect(changeCompanyStatus).toHaveBeenCalledWith(alfa.id, true);
    expect(await screen.findByText('Alfa Serviços foi ativada.')).toBeVisible();
  });

  it('cancelar a confirmação não muda nada', async () => {
    renderWithClient(<CompaniesList />, { session: me });

    await userEvent.click(
      await screen.findByRole('button', { name: 'Desativar Mérya' }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(changeCompanyStatus).not.toHaveBeenCalled();
  });

  it('mostra o erro do server', async () => {
    vi.mocked(changeCompanyStatus).mockRejectedValue(
      new ApiError(404, 'Empresa não encontrada.'),
    );
    renderWithClient(<CompaniesList />, { session: me });

    await userEvent.click(
      await screen.findByRole('button', { name: 'Desativar Mérya' }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Desativar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Empresa não encontrada.',
    );
  });

  it('mostra o aviso deixado pelo formulário', async () => {
    setFlash('/empresas', 'Mérya foi cadastrada.');
    renderWithClient(<CompaniesList />, { session: me });

    expect(await screen.findByText('Mérya foi cadastrada.')).toBeVisible();
  });

  it('a cada navegação nova, mostra o aviso novo, e não o da visita anterior', async () => {
    setFlash('/empresas', 'Alfa foi cadastrada.');
    const { rerender } = renderWithClient(<CompaniesList />, { session: me });
    expect(await screen.findByText('Alfa foi cadastrada.')).toBeVisible();

    // O Next mostra de novo a página guardada, numa navegação nova.
    setFlash('/empresas', 'Bravo foi cadastrada.');
    navigation.bfcacheId = 'nav-2';
    rerender(<CompaniesList />);

    expect(await screen.findByText('Bravo foi cadastrada.')).toBeVisible();
    expect(screen.queryByText('Alfa foi cadastrada.')).not.toBeInTheDocument();
  });

  it('o aviso aparece uma vez', async () => {
    setFlash('/empresas', 'Alfa foi cadastrada.');
    const { rerender } = renderWithClient(<CompaniesList />, { session: me });
    expect(await screen.findByText('Alfa foi cadastrada.')).toBeVisible();

    navigation.bfcacheId = 'nav-2';
    rerender(<CompaniesList />);

    await screen.findByText('Mérya');
    expect(screen.queryByText('Alfa foi cadastrada.')).not.toBeInTheDocument();
  });

  it('ignora o aviso deixado para outra página', async () => {
    setFlash('/usuarios', 'Carla Dias foi cadastrado.');
    renderWithClient(<CompaniesList />, { session: me });

    await screen.findByText('Mérya');
    expect(
      screen.queryByText('Carla Dias foi cadastrado.'),
    ).not.toBeInTheDocument();
  });

  it('lista vazia', async () => {
    respondWith([], 0);
    renderWithClient(<CompaniesList />, { session: me });

    expect(
      await screen.findByText('Nenhuma empresa encontrada.'),
    ).toBeVisible();
  });
});
