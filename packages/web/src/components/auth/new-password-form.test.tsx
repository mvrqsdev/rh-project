import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/client';
import { NewPasswordForm } from './new-password-form';

async function fill(password: string, confirmation: string) {
  const events = userEvent.setup();
  if (password)
    await events.type(screen.getByLabelText('Nova senha'), password);
  if (confirmation) {
    await events.type(
      screen.getByLabelText('Confirme a nova senha'),
      confirmation,
    );
  }
  await events.click(screen.getByRole('button', { name: 'Salvar' }));
}

describe('NewPasswordForm', () => {
  it('exige o tamanho mínimo', async () => {
    const onSubmit = vi.fn();
    render(<NewPasswordForm submitLabel="Salvar" onSubmit={onSubmit} />);

    await fill('curta', 'curta');

    expect(
      await screen.findByText('Use pelo menos 8 caracteres.'),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('exige a confirmação igual', async () => {
    const onSubmit = vi.fn();
    render(<NewPasswordForm submitLabel="Salvar" onSubmit={onSubmit} />);

    await fill('senha-nova-123', 'senha-nova-124');

    expect(
      await screen.findByText('As senhas não conferem.'),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('envia só a senha', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<NewPasswordForm submitLabel="Salvar" onSubmit={onSubmit} />);

    await fill('senha-nova-123', 'senha-nova-123');

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith('senha-nova-123'),
    );
  });

  it('mostra o erro lançado pelo onSubmit', async () => {
    const onSubmit = vi
      .fn()
      .mockRejectedValue(
        new ApiError(0, 'Não foi possível falar com o servidor.'),
      );
    render(<NewPasswordForm submitLabel="Salvar" onSubmit={onSubmit} />);

    await fill('senha-nova-123', 'senha-nova-123');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível falar com o servidor.',
    );
  });
});
