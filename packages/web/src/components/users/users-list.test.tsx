import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listAllCompanies } from '@/lib/api/companies';
import {
  changeUserStatus,
  listUsers,
  resendFirstAccess,
} from '@/lib/api/users';
import { clearFlash, setFlash } from '@/lib/flash';
import {
  makeAuthUser,
  makeCompany,
  makeUser,
  renderWithClient,
} from '@/test/utils';
import { UsersList } from './users-list';

const navigation = vi.hoisted(() => ({
  replace: vi.fn(),
  searchParams: new URLSearchParams(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: navigation.replace }),
  useSearchParams: () => navigation.searchParams,
}));
vi.mock('@/lib/api/users', () => ({
  listUsers: vi.fn(),
  changeUserStatus: vi.fn(),
  resendFirstAccess: vi.fn(),
}));
vi.mock('@/lib/api/companies', () => ({ listAllCompanies: vi.fn() }));

const me = makeAuthUser({ name: 'Ana Admin' });
const merya = makeCompany({ name: 'Mérya' });
const antiga = makeCompany({ name: 'Antiga', isActive: false });

const active = makeUser({
  name: 'Bruno Lima',
  email: 'bruno@rh.test',
  companies: [
    { id: merya.id, name: 'Mérya', isActive: true },
    { id: antiga.id, name: 'Antiga', isActive: false },
  ],
});
const pending = makeUser({
  name: 'Carla Dias',
  email: 'carla@rh.test',
  status: 'pending',
});
const self = makeUser({
  id: me.id,
  name: 'Ana Admin',
  email: me.email,
  isAdmin: true,
});

function respondWith(users = [active, pending, self], total = users.length) {
  vi.mocked(listUsers).mockResolvedValue({
    users,
    total,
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
  vi.mocked(listAllCompanies).mockResolvedValue([antiga, merya]);
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('UsersList', () => {
  it('mostra nome, e-mail, perfil, empresas e status', async () => {
    respondWith();
    renderWithClient(<UsersList />, { session: me });

    expect(await screen.findByText('Bruno Lima')).toBeInTheDocument();
    const bruno = row('Bruno Lima');
    expect(bruno).toHaveTextContent('bruno@rh.test');
    expect(bruno).toHaveTextContent('RH');
    expect(bruno).toHaveTextContent('Mérya, Antiga (inativa)');
    expect(bruno).toHaveTextContent('Ativo');
    expect(row('Carla Dias')).toHaveTextContent('Aguardando primeiro acesso');
    expect(row('Ana Admin')).toHaveTextContent('Administrador');
    expect(listUsers).toHaveBeenCalledWith(
      {
        page: 1,
        perPage: 20,
        search: undefined,
        status: undefined,
        companyId: undefined,
      },
      expect.anything(),
    );
  });

  it('lê os filtros da URL e troca pelos campos, voltando à página 1', async () => {
    navigation.searchParams = new URLSearchParams('page=3&status=active');
    respondWith();
    renderWithClient(<UsersList />, { session: me });
    await screen.findByText('Bruno Lima');

    expect(listUsers).toHaveBeenCalledWith(
      expect.objectContaining({ page: 3, status: 'active' }),
      expect.anything(),
    );

    await userEvent.type(screen.getByLabelText('Nome ou e-mail'), ' bruno ');
    await userEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    expect(navigation.replace).toHaveBeenLastCalledWith(
      '/usuarios?status=active&search=bruno',
    );

    await userEvent.selectOptions(screen.getByLabelText('Empresa'), merya.id);
    expect(navigation.replace).toHaveBeenLastCalledWith(
      `/usuarios?status=active&companyId=${merya.id}`,
    );
    // A empresa inativa também filtra (vínculos antigos).
    expect(
      screen.getByRole('option', { name: 'Antiga (inativa)' }),
    ).toBeInTheDocument();
  });

  it('pagina pela navegação', async () => {
    respondWith([active], 45);
    renderWithClient(<UsersList />, { session: me });

    await userEvent.click(
      await screen.findByRole('button', { name: 'Próxima' }),
    );

    expect(screen.getByText('Página 1 de 3')).toBeInTheDocument();
    expect(navigation.replace).toHaveBeenCalledWith('/usuarios?page=2');
  });

  it('desativa com confirmação e avisa', async () => {
    respondWith();
    vi.mocked(changeUserStatus).mockResolvedValue({
      ...active,
      status: 'inactive',
    });
    renderWithClient(<UsersList />, { session: me });

    await userEvent.click(
      await screen.findByRole('button', { name: 'Desativar Bruno Lima' }),
    );
    const dialog = screen.getByRole('alertdialog', {
      name: 'Desativar usuário?',
    });
    expect(dialog).toHaveTextContent('perde o acesso na hora');
    expect(changeUserStatus).not.toHaveBeenCalled();

    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Desativar' }),
    );

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Bruno Lima foi desativado',
    );
    expect(changeUserStatus).toHaveBeenCalledWith(active.id, false);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('cancelar a confirmação não muda nada', async () => {
    respondWith();
    renderWithClient(<UsersList />, { session: me });

    await userEvent.click(
      await screen.findByRole('button', { name: 'Desativar Bruno Lima' }),
    );
    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(changeUserStatus).not.toHaveBeenCalled();
  });

  it('ativa um inativo', async () => {
    const inactive = makeUser({ name: 'Davi Reis', status: 'inactive' });
    respondWith([inactive]);
    vi.mocked(changeUserStatus).mockResolvedValue({
      ...inactive,
      status: 'active',
    });
    renderWithClient(<UsersList />, { session: me });

    await userEvent.click(
      await screen.findByRole('button', { name: 'Ativar Davi Reis' }),
    );
    await userEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Ativar',
      }),
    );

    await waitFor(() =>
      expect(changeUserStatus).toHaveBeenCalledWith(inactive.id, true),
    );
  });

  it('o admin não desativa a si mesmo', async () => {
    respondWith();
    renderWithClient(<UsersList />, { session: me });

    expect(
      await screen.findByRole('button', { name: 'Desativar Ana Admin' }),
    ).toBeDisabled();
  });

  it('reenvia o primeiro acesso só para quem está aguardando', async () => {
    respondWith();
    vi.mocked(resendFirstAccess).mockResolvedValue();
    renderWithClient(<UsersList />, { session: me });

    await screen.findByText('Bruno Lima');
    expect(
      within(row('Bruno Lima')).queryByRole('button', { name: /Reenviar/ }),
    ).not.toBeInTheDocument();

    await userEvent.click(
      screen.getByRole('button', {
        name: 'Reenviar primeiro acesso para Carla Dias',
      }),
    );

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Link de primeiro acesso reenviado para carla@rh.test',
    );
    expect(resendFirstAccess).toHaveBeenCalledWith(pending.id);
  });

  it('mostra o erro do server numa ação', async () => {
    respondWith();
    const { ApiError } = await import('@/lib/api/client');
    vi.mocked(resendFirstAccess).mockRejectedValue(
      new ApiError(409, 'Este usuário já fez o primeiro acesso.'),
    );
    renderWithClient(<UsersList />, { session: me });

    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Reenviar primeiro acesso para Carla Dias',
      }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Este usuário já fez o primeiro acesso.',
    );
  });

  it('mostra o aviso deixado pelo formulário', async () => {
    setFlash('/usuarios', 'Carla Dias foi cadastrado.');
    respondWith();
    renderWithClient(<UsersList />, { session: me });

    expect(screen.getByText('Carla Dias foi cadastrado.')).toBeInTheDocument();
    expect(await screen.findByText('Bruno Lima')).toBeInTheDocument();
  });

  it('lista vazia', async () => {
    respondWith([]);
    renderWithClient(<UsersList />, { session: me });

    expect(
      await screen.findByText('Nenhum usuário encontrado.'),
    ).toBeInTheDocument();
  });

  it('ignora filtros inválidos na URL, sem mandar para a API', async () => {
    navigation.searchParams = new URLSearchParams(
      'page=999999&status=talvez&companyId=nao-e-uuid&search=%20%20',
    );
    respondWith();
    renderWithClient(<UsersList />, { session: me });
    await screen.findByText('Bruno Lima');

    expect(listUsers).toHaveBeenCalledWith(
      {
        page: 1,
        perPage: 20,
        search: undefined,
        status: undefined,
        companyId: undefined,
      },
      expect.anything(),
    );
  });

  it('página além do fim: avisa e volta para a última', async () => {
    navigation.searchParams = new URLSearchParams('page=9');
    vi.mocked(listUsers).mockResolvedValue({
      users: [],
      total: 45,
      page: 9,
      perPage: 20,
    });
    renderWithClient(<UsersList />, { session: me });

    expect(
      await screen.findByText('Não há usuários nesta página.'),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Anterior' }));

    expect(navigation.replace).toHaveBeenCalledWith('/usuarios?page=3');
  });

  it('um reenvio por vez', async () => {
    const other = makeUser({ name: 'Eva Melo', status: 'pending' });
    respondWith([pending, other]);
    vi.mocked(resendFirstAccess).mockReturnValue(new Promise(() => {}));
    renderWithClient(<UsersList />, { session: me });

    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Reenviar primeiro acesso para Carla Dias',
      }),
    );

    expect(
      screen.getByRole('button', {
        name: 'Reenviar primeiro acesso para Eva Melo',
      }),
    ).toBeDisabled();
  });

  it('a confirmação devolve o foco ao botão que a abriu', async () => {
    respondWith();
    renderWithClient(<UsersList />, { session: me });
    const button = await screen.findByRole('button', {
      name: 'Desativar Bruno Lima',
    });

    await userEvent.click(button);
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus();
    // Tab não sai do diálogo.
    await userEvent.tab();
    await userEvent.tab();
    expect(screen.getByRole('alertdialog')).toContainElement(
      document.activeElement as HTMLElement,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(button).toHaveFocus();
  });
});
