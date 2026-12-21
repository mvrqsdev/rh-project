import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getSessionUser } from '@/lib/api/auth';
import { ApiError } from '@/lib/api/client';
import { renderWithClient } from '@/test/utils';
import { AppShell } from './app-shell';

const navigation = vi.hoisted(() => ({ pathname: '/' }));

vi.mock('next/navigation', () => ({
  usePathname: () => navigation.pathname,
  useRouter: () => ({ replace: vi.fn() }),
}));
vi.mock('@/lib/api/me', () => ({
  getMyCompanies: vi.fn(async () => ({
    companies: [],
    activeCompanyId: null,
  })),
  switchActiveCompany: vi.fn(),
}));
vi.mock('@/lib/api/auth', () => ({
  getSessionUser: vi.fn(),
  signOut: vi.fn(),
}));

const admin = {
  id: 'u1',
  name: 'Ana',
  email: 'ana@rh.test',
  isAdmin: true,
  companies: [],
};

afterEach(() => {
  vi.clearAllMocks();
});

describe('AppShell', () => {
  it('carrega o usuário e monta a sidebar com o conteúdo', async () => {
    vi.mocked(getSessionUser).mockResolvedValue(admin);
    renderWithClient(<AppShell>conteúdo</AppShell>);

    // A página já aparece enquanto o usuário carrega; só a sidebar espera.
    expect(screen.getByRole('status')).toHaveTextContent('Carregando');
    expect(screen.getByRole('main')).toHaveTextContent('conteúdo');
    expect(
      await screen.findByRole('link', { name: 'Usuários' }),
    ).toBeInTheDocument();
  });

  it('401: mostra que está indo para o login, sem o conteúdo', async () => {
    vi.mocked(getSessionUser).mockRejectedValue(new ApiError(401, 'x'));
    renderWithClient(<AppShell>conteúdo</AppShell>);

    expect(
      await screen.findByText('Sua sessão terminou. Indo para o login…'),
    ).toBeInTheDocument();
    expect(screen.queryByText('conteúdo')).not.toBeInTheDocument();
  });

  it('outro erro: mostra e deixa tentar de novo', async () => {
    vi.mocked(getSessionUser)
      .mockRejectedValueOnce(new ApiError(0, 'Sem conexão.'))
      .mockResolvedValueOnce(admin);
    renderWithClient(<AppShell>conteúdo</AppShell>);

    expect(await screen.findByRole('alert')).toHaveTextContent('Sem conexão.');
    await userEvent.click(
      screen.getByRole('button', { name: 'Tentar de novo' }),
    );

    expect(await screen.findByText('conteúdo')).toBeInTheDocument();
  });

  it('no celular, o menu abre pelo botão e fecha ao escolher uma página', async () => {
    vi.mocked(getSessionUser).mockResolvedValue(admin);
    renderWithClient(<AppShell>conteúdo</AppShell>);

    const toggle = await screen.findByRole('button', { name: 'Menu' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await userEvent.click(toggle);

    expect(toggle).toHaveAttribute('aria-expanded', 'true');

    await userEvent.click(screen.getByRole('link', { name: 'Usuários' }));
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });
});
