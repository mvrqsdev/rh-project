import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { requestPasswordReset } from '@/lib/api/auth';
import { ApiError } from '@/lib/api/client';
import { ForgotPasswordForm } from './forgot-password-form';

vi.mock('@/lib/api/auth', () => ({ requestPasswordReset: vi.fn() }));

afterEach(() => {
  vi.clearAllMocks();
});

async function submit(email: string) {
  const events = userEvent.setup();
  if (email) await events.type(screen.getByLabelText('E-mail'), email);
  await events.click(screen.getByRole('button', { name: 'Enviar link' }));
}

describe('ForgotPasswordForm', () => {
  it('valida o e-mail', async () => {
    render(<ForgotPasswordForm />);

    await submit('ana');

    expect(
      await screen.findByText('Informe um e-mail válido.'),
    ).toBeInTheDocument();
    expect(requestPasswordReset).not.toHaveBeenCalled();
  });

  it('mostra a mesma mensagem exista a conta ou não', async () => {
    vi.mocked(requestPasswordReset).mockResolvedValue();
    render(<ForgotPasswordForm />);

    await submit('ana@rh.test');

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Se o e-mail estiver cadastrado, você vai receber um link',
    );
    expect(requestPasswordReset).toHaveBeenCalledWith({ email: 'ana@rh.test' });
    expect(
      screen.getByRole('link', { name: 'Voltar para o login' }),
    ).toHaveAttribute('href', '/login');
  });

  it('mostra o limite de tentativas e mantém o formulário', async () => {
    vi.mocked(requestPasswordReset).mockRejectedValue(
      new ApiError(429, 'Muitas tentativas seguidas.'),
    );
    render(<ForgotPasswordForm />);

    await submit('ana@rh.test');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Muitas tentativas seguidas.',
    );
    expect(screen.getByLabelText('E-mail')).toBeInTheDocument();
  });
});
