import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeAuthUser, renderWithClient } from '@/test/utils';
import { Welcome } from './welcome';

const NO_COMPANY = /Nenhuma empresa está vinculada ao seu usuário/;

describe('Welcome', () => {
  it('avisa o RH sem empresa vinculada para procurar a TI', () => {
    renderWithClient(<Welcome />, {
      session: makeAuthUser({
        name: 'Bruno Lima',
        isAdmin: false,
        companies: [],
      }),
    });

    expect(
      screen.getByRole('heading', { name: 'Olá, Bruno!' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(NO_COMPANY);
    expect(screen.getByRole('status')).toHaveTextContent('Procure a TI.');
  });

  it('não avisa quem tem empresa nem o administrador', () => {
    const { unmount } = renderWithClient(<Welcome />, {
      session: makeAuthUser({
        isAdmin: false,
        companies: [
          { id: '00000000-0000-4000-8000-000000000999', name: 'Mérya' },
        ],
      }),
    });
    expect(screen.queryByText(NO_COMPANY)).not.toBeInTheDocument();
    unmount();

    renderWithClient(<Welcome />, { session: makeAuthUser({ isAdmin: true }) });
    expect(screen.queryByText(NO_COMPANY)).not.toBeInTheDocument();
  });
});
