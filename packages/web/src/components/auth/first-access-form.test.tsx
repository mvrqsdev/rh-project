import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/client';
import { completeFirstAccess } from '@/lib/api/users';
import { SESSION_QUERY_KEY } from '@/lib/auth/session';
import { makeAuthUser, renderWithClient } from '@/test/utils';
import { FirstAccessForm } from './first-access-form';

const navigation = vi.hoisted(() => ({
  replace: vi.fn(),
  searchParams: new URLSearchParams(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: navigation.replace }),
  useSearchParams: () => navigation.searchParams,
}));
vi.mock('@/lib/api/users', () => ({ completeFirstAccess: vi.fn() }));

afterEach(() => {
  vi.clearAllMocks();
});

async function definePassword() {
  const events = userEvent.setup();
  await events.type(screen.getByLabelText('Nova senha'), 'senha-nova-123');
  await events.type(
    screen.getByLabelText('Confirme a nova senha'),
    'senha-nova-123',
  );
  await events.click(
    screen.getByRole('button', { name: 'Definir senha e entrar' }),
  );
}

describe('FirstAccessForm', () => {
  it('define a senha pelo link e já entra no sistema', async () => {
    const user = makeAuthUser({ isAdmin: false });
    navigation.searchParams = new URLSearchParams('token=abc');
    vi.mocked(completeFirstAccess).mockResolvedValue(user);
    const { client } = renderWithClient(<FirstAccessForm />);

    await definePassword();

    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('/'));
    expect(completeFirstAccess).toHaveBeenCalledWith({
      token: 'abc',
      password: 'senha-nova-123',
    });
    expect(client.getQueryData(SESSION_QUERY_KEY)).toEqual(user);
    // O formulário some: um segundo clique não reenvia o link já gasto.
    expect(screen.getByRole('status')).toHaveTextContent('Entrando…');
    expect(
      screen.queryByRole('button', { name: 'Definir senha e entrar' }),
    ).not.toBeInTheDocument();
  });

  it('link expirado, usado ou substituído: orienta a pedir o reenvio à TI', async () => {
    navigation.searchParams = new URLSearchParams('token=velho');
    vi.mocked(completeFirstAccess).mockRejectedValue(
      new ApiError(400, 'Link inválido ou expirado.'),
    );
    renderWithClient(<FirstAccessForm />);

    await definePassword();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Peça à TI que reenvie o seu primeiro acesso.',
    );
    expect(screen.queryByLabelText('Nova senha')).not.toBeInTheDocument();
    expect(navigation.replace).not.toHaveBeenCalled();
  });

  it('sem token, já mostra a orientação', () => {
    navigation.searchParams = new URLSearchParams();
    renderWithClient(<FirstAccessForm />);

    expect(screen.getByRole('alert')).toHaveTextContent('Peça à TI');
    expect(
      screen.getByRole('link', { name: 'Já definiu a senha? Entrar' }),
    ).toHaveAttribute('href', '/login');
  });

  it('outros erros ficam no formulário', async () => {
    navigation.searchParams = new URLSearchParams('token=abc');
    vi.mocked(completeFirstAccess).mockRejectedValue(
      new ApiError(429, 'Muitas tentativas.'),
    );
    renderWithClient(<FirstAccessForm />);

    await definePassword();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Muitas tentativas.',
    );
    expect(screen.getByLabelText('Nova senha')).toBeInTheDocument();
  });
});
