import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeAuthUser, renderWithClient } from '@/test/utils';
import { RequireAdmin } from './require-admin';

describe('RequireAdmin', () => {
  it('mostra a página para o administrador', () => {
    renderWithClient(<RequireAdmin>usuários</RequireAdmin>, {
      session: makeAuthUser({ isAdmin: true }),
    });

    expect(screen.getByText('usuários')).toBeInTheDocument();
  });

  it('espera a sessão sem mostrar a página', () => {
    renderWithClient(<RequireAdmin>usuários</RequireAdmin>);

    expect(screen.getByRole('status')).toHaveTextContent('Carregando');
    expect(screen.queryByText('usuários')).not.toBeInTheDocument();
  });

  it('bloqueia quem não é administrador', () => {
    renderWithClient(<RequireAdmin>usuários</RequireAdmin>, {
      session: makeAuthUser({ isAdmin: false }),
    });

    expect(screen.queryByText('usuários')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Esta página é só para administradores.',
    );
  });
});
