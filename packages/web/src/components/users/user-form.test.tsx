import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Activity } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/client';
import { listAllCompanies } from '@/lib/api/companies';
import { createUser, updateUser } from '@/lib/api/users';
import { clearFlash, peekFlash } from '@/lib/flash';
import {
  makeAuthUser,
  makeCompany,
  makeUser,
  renderWithClient,
} from '@/test/utils';
import { UserForm } from './user-form';

const navigation = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: navigation.push }),
}));
vi.mock('@/lib/api/users', () => ({
  createUser: vi.fn(),
  updateUser: vi.fn(),
}));
vi.mock('@/lib/api/companies', () => ({ listAllCompanies: vi.fn() }));

const me = makeAuthUser();
const merya = makeCompany({
  name: 'Mérya',
  logoUrl: 'https://s3.test/merya.png',
});
const cdip = makeCompany({ name: 'CDIP' });
const antiga = makeCompany({ name: 'Antiga', isActive: false });
const outraInativa = makeCompany({ name: 'Outra Inativa', isActive: false });

beforeEach(() => {
  vi.mocked(listAllCompanies).mockResolvedValue([
    antiga,
    cdip,
    merya,
    outraInativa,
  ]);
  clearFlash();
});

afterEach(() => {
  vi.clearAllMocks();
});

async function fillNew() {
  await userEvent.type(screen.getByLabelText('Nome'), 'Carla Dias');
  await userEvent.type(screen.getByLabelText('E-mail'), ' carla@rh.test ');
}

describe('UserForm', () => {
  it('oferece só as empresas ativas, com a logo', async () => {
    renderWithClient(<UserForm />, { session: me });

    const picker = await screen.findByRole('group', {
      name: 'Empresas vinculadas',
    });
    const options = within(picker).getAllByRole('checkbox');
    expect(options).toHaveLength(2);
    expect(options[0]).toHaveAccessibleName('CDIP');
    expect(options[1]).toHaveAccessibleName('Mérya');
    // Sem logo, as iniciais; com logo, a imagem da URL assinada.
    expect(options[1].closest('label')?.querySelector('img')).toHaveAttribute(
      'src',
      'https://s3.test/merya.png',
    );
  });

  it('cadastra com as empresas marcadas e volta para a lista com o aviso', async () => {
    vi.mocked(createUser).mockResolvedValue(
      makeUser({
        name: 'Carla Dias',
        email: 'carla@rh.test',
        status: 'pending',
      }),
    );
    renderWithClient(<UserForm />, { session: me });
    await fillNew();
    await userEvent.click(await screen.findByLabelText(/Mérya/));
    await userEvent.click(screen.getByLabelText(/CDIP/));
    await userEvent.click(screen.getByLabelText('Administrador (TI)'));

    await userEvent.click(
      screen.getByRole('button', { name: 'Cadastrar e enviar acesso' }),
    );

    await waitFor(() =>
      expect(navigation.push).toHaveBeenCalledWith('/usuarios'),
    );
    expect(createUser).toHaveBeenCalledWith({
      name: 'Carla Dias',
      email: 'carla@rh.test',
      isAdmin: true,
      companyIds: [merya.id, cdip.id],
    });
    expect(peekFlash('/usuarios')?.message).toBe(
      'Carla Dias foi cadastrado. O link de primeiro acesso foi enviado para carla@rh.test.',
    );
  });

  it('depois de cadastrar, ao esconder a página, o formulário recomeça', async () => {
    // O Next esconde a página com <Activity> e a mostra de novo com o estado.
    vi.mocked(createUser).mockResolvedValue(makeUser({ name: 'Carla Dias' }));
    const { rerender } = renderWithClient(
      <Activity mode="visible">
        <UserForm />
      </Activity>,
      { session: me },
    );
    await screen.findByRole('group', { name: 'Empresas vinculadas' });
    await fillNew();
    await userEvent.click(
      screen.getByRole('button', { name: 'Cadastrar e enviar acesso' }),
    );
    await waitFor(() => expect(navigation.push).toHaveBeenCalled());

    rerender(
      <Activity mode="hidden">
        <UserForm />
      </Activity>,
    );
    rerender(
      <Activity mode="visible">
        <UserForm />
      </Activity>,
    );

    expect(
      screen.getByRole('button', { name: 'Cadastrar e enviar acesso' }),
    ).toBeEnabled();
    expect(screen.getByLabelText('Nome')).toHaveValue('');
  });

  it('valida antes de chamar o server', async () => {
    renderWithClient(<UserForm />, { session: me });
    await screen.findByRole('group', { name: 'Empresas vinculadas' });

    await userEvent.type(screen.getByLabelText('E-mail'), 'carla');
    await userEvent.click(
      screen.getByRole('button', { name: 'Cadastrar e enviar acesso' }),
    );

    expect(
      await screen.findByText('Informe um e-mail válido.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Informe o nome do usuário.')).toBeInTheDocument();
    expect(createUser).not.toHaveBeenCalled();
  });

  it('e-mail repetido aparece no campo de e-mail', async () => {
    vi.mocked(createUser).mockRejectedValue(
      new ApiError(409, 'Já existe um usuário com o e-mail carla@rh.test.'),
    );
    renderWithClient(<UserForm />, { session: me });
    await screen.findByRole('group', { name: 'Empresas vinculadas' });
    await fillNew();

    await userEvent.click(
      screen.getByRole('button', { name: 'Cadastrar e enviar acesso' }),
    );

    expect(
      await screen.findByText(
        'Já existe um usuário com o e-mail carla@rh.test.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('E-mail')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(navigation.push).not.toHaveBeenCalled();
  });

  it('empresa recusada pelo server aparece na seleção de empresas', async () => {
    vi.mocked(createUser).mockRejectedValue(
      new ApiError(
        400,
        'Vincule o usuário só a empresas cadastradas e ativas.',
      ),
    );
    renderWithClient(<UserForm />, { session: me });
    await fillNew();
    await userEvent.click(await screen.findByLabelText(/Mérya/));

    await userEvent.click(
      screen.getByRole('button', { name: 'Cadastrar e enviar acesso' }),
    );

    const picker = screen.getByRole('group', { name: 'Empresas vinculadas' });
    expect(
      await within(picker).findByText(
        'Vincule o usuário só a empresas cadastradas e ativas.',
      ),
    ).toBeInTheDocument();
  });

  it('outro erro aparece acima do formulário', async () => {
    vi.mocked(createUser).mockRejectedValue(new ApiError(0, 'Sem conexão.'));
    renderWithClient(<UserForm />, { session: me });
    await screen.findByRole('group', { name: 'Empresas vinculadas' });
    await fillNew();

    await userEvent.click(
      screen.getByRole('button', { name: 'Cadastrar e enviar acesso' }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('Sem conexão.');
  });

  it('edita, mantendo o vínculo com uma empresa que foi desativada', async () => {
    const user = makeUser({
      name: 'Bruno Lima',
      email: 'bruno@rh.test',
      companies: [
        { id: antiga.id, name: 'Antiga', isActive: false },
        { id: merya.id, name: 'Mérya', isActive: true },
      ],
    });
    vi.mocked(updateUser).mockResolvedValue(user);
    renderWithClient(<UserForm user={user} />, { session: me });

    const picker = await screen.findByRole('group', {
      name: 'Empresas vinculadas',
    });
    expect(within(picker).getByLabelText(/Antiga/)).toBeChecked();
    expect(within(picker).getByText('(inativa)')).toBeInTheDocument();
    // A outra empresa inativa, sem vínculo, não é oferecida.
    expect(within(picker).queryByText(/Outra Inativa/)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Nome')).toHaveValue('Bruno Lima');

    await userEvent.click(
      screen.getByRole('button', { name: 'Salvar alterações' }),
    );

    await waitFor(() =>
      expect(updateUser).toHaveBeenCalledWith(user.id, {
        name: 'Bruno Lima',
        email: 'bruno@rh.test',
        isAdmin: false,
        companyIds: [antiga.id, merya.id],
      }),
    );
    await waitFor(() =>
      expect(navigation.push).toHaveBeenCalledWith('/usuarios'),
    );
    expect(peekFlash('/usuarios')?.message).toBe(
      'Alterações em Bruno Lima salvas.',
    );
  });

  it('desmarcar a empresa desativada remove o vínculo', async () => {
    const user = makeUser({
      companies: [{ id: antiga.id, name: 'Antiga', isActive: false }],
    });
    vi.mocked(updateUser).mockResolvedValue(user);
    renderWithClient(<UserForm user={user} />, { session: me });

    await userEvent.click(await screen.findByLabelText(/Antiga/));
    await userEvent.click(
      screen.getByRole('button', { name: 'Salvar alterações' }),
    );

    await waitFor(() =>
      expect(updateUser).toHaveBeenCalledWith(
        user.id,
        expect.objectContaining({ companyIds: [] }),
      ),
    );
  });

  it('o admin não tira o próprio perfil de administrador', async () => {
    const self = makeUser({ id: me.id, isAdmin: true });
    renderWithClient(<UserForm user={self} />, { session: me });

    const checkbox = screen.getByLabelText('Administrador (TI)');
    expect(checkbox).toBeChecked();
    expect(checkbox).toBeDisabled();
    expect(
      screen.getByText(
        'Você não pode tirar o seu próprio perfil de administrador.',
      ),
    ).toBeInTheDocument();
  });

  it('o perfil de admin de outro usuário pode ser tirado', async () => {
    const other = makeUser({ isAdmin: true });
    vi.mocked(updateUser).mockResolvedValue(other);
    renderWithClient(<UserForm user={other} />, { session: me });

    const checkbox = screen.getByLabelText('Administrador (TI)');
    expect(checkbox).toBeEnabled();
    await userEvent.click(checkbox);
    await userEvent.click(
      screen.getByRole('button', { name: 'Salvar alterações' }),
    );

    await waitFor(() =>
      expect(updateUser).toHaveBeenCalledWith(
        other.id,
        expect.objectContaining({ isAdmin: false }),
      ),
    );
  });

  it('pendente: avisa que trocar o e-mail manda um novo link', () => {
    renderWithClient(<UserForm user={makeUser({ status: 'pending' })} />, {
      session: me,
    });

    expect(
      screen.getByText(
        'Trocar o e-mail manda um novo link de primeiro acesso para o endereço novo.',
      ),
    ).toBeInTheDocument();
  });

  it('nome recusado pelo server aparece no campo de nome', async () => {
    vi.mocked(createUser).mockRejectedValue(
      new ApiError(
        400,
        'O nome do usuário é obrigatório e tem até 200 caracteres.',
      ),
    );
    renderWithClient(<UserForm />, { session: me });
    await screen.findByRole('group', { name: 'Empresas vinculadas' });
    await fillNew();

    await userEvent.click(
      screen.getByRole('button', { name: 'Cadastrar e enviar acesso' }),
    );

    expect(
      await screen.findByText(
        'O nome do usuário é obrigatório e tem até 200 caracteres.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Nome')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it('403 do próprio perfil vai para o campo; o do guard, para o topo', async () => {
    const other = makeUser({ isAdmin: true });
    vi.mocked(updateUser)
      .mockRejectedValueOnce(
        new ApiError(
          403,
          'Você não pode remover o seu próprio perfil de administrador.',
        ),
      )
      .mockRejectedValueOnce(new ApiError(403, 'Apenas administradores.'));
    renderWithClient(<UserForm user={other} />, { session: me });
    await screen.findByRole('group', { name: 'Empresas vinculadas' });
    const save = screen.getByRole('button', { name: 'Salvar alterações' });

    await userEvent.click(save);
    expect(
      await screen.findByText(
        'Você não pode remover o seu próprio perfil de administrador.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await userEvent.click(save);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Apenas administradores.',
    );
  });

  it('editando a si mesmo, atualiza também a sessão', async () => {
    const self = makeUser({ id: me.id, isAdmin: true, name: 'Ana Admin' });
    vi.mocked(updateUser).mockResolvedValue(self);
    const { client } = renderWithClient(<UserForm user={self} />, {
      session: me,
    });
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    await screen.findByRole('group', { name: 'Empresas vinculadas' });

    await userEvent.click(
      screen.getByRole('button', { name: 'Salvar alterações' }),
    );

    await waitFor(() =>
      expect(navigation.push).toHaveBeenCalledWith('/usuarios'),
    );
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['session'] });
  });

  it('o botão continua ocupado até a lista abrir (sem segundo envio)', async () => {
    vi.mocked(createUser).mockResolvedValue(makeUser());
    renderWithClient(<UserForm />, { session: me });
    await screen.findByRole('group', { name: 'Empresas vinculadas' });
    await fillNew();

    await userEvent.click(
      screen.getByRole('button', { name: 'Cadastrar e enviar acesso' }),
    );

    await waitFor(() => expect(navigation.push).toHaveBeenCalled());
    expect(
      screen.getByRole('button', { name: 'Cadastrar e enviar acesso' }),
    ).toBeDisabled();
    expect(createUser).toHaveBeenCalledTimes(1);
  });

  it('Enter no filtro de empresas não envia o formulário', async () => {
    vi.mocked(listAllCompanies).mockResolvedValue(
      ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((name) =>
        makeCompany({ name: `Empresa ${name}` }),
      ),
    );
    renderWithClient(<UserForm />, { session: me });
    await fillNew();

    await userEvent.type(
      await screen.findByLabelText('Filtrar empresas'),
      'G{Enter}',
    );

    const picker = screen.getByRole('group', { name: 'Empresas vinculadas' });
    expect(within(picker).getAllByRole('checkbox')).toHaveLength(1);
    expect(createUser).not.toHaveBeenCalled();
  });
});
