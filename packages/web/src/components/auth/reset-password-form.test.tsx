import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetPassword, signOut } from '@/lib/api/auth';
import { ApiError } from '@/lib/api/client';
import { renderWithClient } from '@/test/utils';
import { ResetPasswordForm } from './reset-password-form';

const navigation = vi.hoisted(() => ({ searchParams: new URLSearchParams() }));

vi.mock('next/navigation', () => ({
  useSearchParams: () => navigation.searchParams,
}));
vi.mock('@/lib/api/auth', () => ({ resetPassword: vi.fn(), signOut: vi.fn() }));

afterEach(() => {
  vi.clearAllMocks();
});

async function submitPassword() {
  const events = userEvent.setup();
  await events.type(screen.getByLabelText('Nova senha'), 'senha-nova-123');
  await events.type(
    screen.getByLabelText('Confirme a nova senha'),
    'senha-nova-123',
  );
  await events.click(screen.getByRole('button', { name: 'Salvar senha' }));
}

describe('ResetPasswordForm', () => {
  it('sem token, avisa e oferece um novo link', () => {
    navigation.searchParams = new URLSearchParams();
    renderWithClient(<ResetPasswordForm />);

    expect(screen.getByRole('alert')).toHaveTextContent('Este link é inválido');
    expect(
      screen.getByRole('link', { name: 'Pedir um novo link' }),
    ).toHaveAttribute('href', '/esqueci-senha');
  });

  it('troca a senha com o token do link e manda entrar de novo', async () => {
    navigation.searchParams = new URLSearchParams('token=abc');
    window.history.replaceState(null, '', '/redefinir-senha?token=abc');
    vi.mocked(resetPassword).mockResolvedValue();
    vi.mocked(signOut).mockRejectedValue(new Error('rede'));
    renderWithClient(<ResetPasswordForm />);

    await submitPassword();

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Senha alterada. Entre com a senha nova.',
    );
    expect(resetPassword).toHaveBeenCalledWith({
      token: 'abc',
      password: 'senha-nova-123',
    });
    // O reset derruba todas as sessões: apaga o cookie deste navegador (um
    // erro aí não atrapalha) e tira o token da URL.
    expect(signOut).toHaveBeenCalled();
    expect(window.location.search).toBe('');
    expect(
      screen.getByRole('link', { name: 'Ir para o login' }),
    ).toHaveAttribute('href', '/login');
  });

  it('link expirado ou usado: mostra a mensagem do server', async () => {
    navigation.searchParams = new URLSearchParams('token=velho');
    vi.mocked(resetPassword).mockRejectedValue(
      new ApiError(
        400,
        'Link inválido ou expirado. Peça um novo em "Esqueci minha senha".',
      ),
    );
    renderWithClient(<ResetPasswordForm />);

    await submitPassword();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Link inválido ou expirado.',
    );
    expect(screen.queryByLabelText('Nova senha')).not.toBeInTheDocument();
    expect(signOut).not.toHaveBeenCalled();
  });

  it('outros erros ficam no formulário, para tentar de novo', async () => {
    navigation.searchParams = new URLSearchParams('token=abc');
    vi.mocked(resetPassword).mockRejectedValue(
      new ApiError(429, 'Muitas tentativas.'),
    );
    renderWithClient(<ResetPasswordForm />);

    await submitPassword();

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('Muitas tentativas.'),
    );
    expect(screen.getByLabelText('Nova senha')).toBeInTheDocument();
  });
});
