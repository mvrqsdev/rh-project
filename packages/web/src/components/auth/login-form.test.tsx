import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signIn } from '@/lib/api/auth';
import { ApiError } from '@/lib/api/client';
import { SESSION_QUERY_KEY } from '@/lib/auth/session';
import { renderWithClient } from '@/test/utils';
import { LoginForm } from './login-form';

const navigation = vi.hoisted(() => ({
  replace: vi.fn(),
  searchParams: new URLSearchParams(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: navigation.replace }),
  useSearchParams: () => navigation.searchParams,
}));
vi.mock('@/lib/api/auth', () => ({ signIn: vi.fn() }));

const user = { id: 'u1', name: 'Ana', email: 'ana@rh.test', isAdmin: false };

beforeEach(() => {
  navigation.searchParams = new URLSearchParams();
});

afterEach(() => {
  vi.clearAllMocks();
});

async function fillAndSubmit(email: string, password: string) {
  const events = userEvent.setup();
  if (email) await events.type(screen.getByLabelText('E-mail'), email);
  if (password) await events.type(screen.getByLabelText('Senha'), password);
  await events.click(screen.getByRole('button', { name: 'Entrar' }));
}

describe('LoginForm', () => {
  it('valida antes de chamar o server', async () => {
    renderWithClient(<LoginForm />);

    await fillAndSubmit('', '');
    expect(await screen.findAllByText('Preencha este campo.')).toHaveLength(2);

    await fillAndSubmit('ana', 'x');
    expect(
      await screen.findByText('Informe um e-mail válido.'),
    ).toBeInTheDocument();
    expect(signIn).not.toHaveBeenCalled();
  });

  it('entra, guarda o usuário e volta para a página pedida', async () => {
    vi.mocked(signIn).mockResolvedValue(user);
    navigation.searchParams = new URLSearchParams('next=/usuarios?page=2');
    const { client } = renderWithClient(<LoginForm />);

    await fillAndSubmit('  ana@rh.test ', 'senha-123');

    await waitFor(() =>
      expect(navigation.replace).toHaveBeenCalledWith('/usuarios?page=2'),
    );
    expect(signIn).toHaveBeenCalledWith({
      email: 'ana@rh.test',
      password: 'senha-123',
    });
    expect(client.getQueryData(SESSION_QUERY_KEY)).toEqual(user);
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeDisabled();
  });

  it('ignora um ?next= para outro site', async () => {
    vi.mocked(signIn).mockResolvedValue(user);
    navigation.searchParams = new URLSearchParams('next=//evil.com');
    renderWithClient(<LoginForm />);

    await fillAndSubmit('ana@rh.test', 'senha-123');

    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('/'));
  });

  it('mostra o erro do server e deixa tentar de novo', async () => {
    vi.mocked(signIn).mockRejectedValue(
      new ApiError(401, 'E-mail ou senha inválidos.'),
    );
    renderWithClient(<LoginForm />);

    await fillAndSubmit('ana@rh.test', 'errada');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'E-mail ou senha inválidos.',
    );
    expect(navigation.replace).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeEnabled();
  });

  it('tem o link de esqueci minha senha', () => {
    renderWithClient(<LoginForm />);

    expect(
      screen.getByRole('link', { name: 'Esqueci minha senha' }),
    ).toHaveAttribute('href', '/esqueci-senha');
  });
});
