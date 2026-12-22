import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signOut } from '@/lib/api/auth';
import { browser } from '@/lib/api/client';
import { getMyCompanies, switchActiveCompany } from '@/lib/api/me';
import { renderWithClient, uuid } from '@/test/utils';
import { Sidebar } from './sidebar';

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
vi.mock('@/lib/api/auth', () => ({ signOut: vi.fn() }));

const rh = {
  id: 'u1',
  name: 'Bruno Lima',
  email: 'bruno@rh.test',
  isAdmin: false,
  companies: [],
};
const admin = { ...rh, isAdmin: true };

beforeEach(() => {
  navigation.pathname = '/';
  vi.spyOn(browser, 'assign').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe('Sidebar', () => {
  it('não mostra a administração para o RH', () => {
    renderWithClient(<Sidebar user={rh} />);

    expect(screen.getByRole('link', { name: 'Início' })).toBeInTheDocument();
    expect(screen.queryByText('Administração')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Usuários' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Empresas' }),
    ).not.toBeInTheDocument();
  });

  it('mostra Empresas e Usuários para o administrador', () => {
    renderWithClient(<Sidebar user={admin} />);

    const section = screen.getByRole('region', { name: 'Administração' });
    expect(
      within(section).getByRole('link', { name: 'Empresas' }),
    ).toHaveAttribute('href', '/empresas');
    expect(
      within(section).getByRole('link', { name: 'Usuários' }),
    ).toHaveAttribute('href', '/usuarios');
  });

  it('marca a página atual, também nas subpáginas', () => {
    navigation.pathname = '/usuarios/123';
    renderWithClient(<Sidebar user={admin} />);

    expect(screen.getByRole('link', { name: 'Usuários' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('link', { name: 'Início' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('mostra o seletor de empresas e, ao trocar, fecha o menu', async () => {
    const acme = { id: uuid(), name: 'Acme', logoUrl: null };
    const merya = { id: uuid(), name: 'Mérya', logoUrl: null };
    vi.mocked(getMyCompanies).mockResolvedValueOnce({
      companies: [acme, merya],
      activeCompanyId: acme.id,
    });
    vi.mocked(switchActiveCompany).mockResolvedValueOnce({
      companies: [acme, merya],
      activeCompanyId: merya.id,
    });
    const onNavigate = vi.fn();
    renderWithClient(<Sidebar user={rh} onNavigate={onNavigate} />);

    await userEvent.click(
      await screen.findByRole('button', { name: 'Acme, trocar de empresa' }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Mérya' }));

    await waitFor(() => expect(onNavigate).toHaveBeenCalled());
  });

  it('mostra o usuário e sai', async () => {
    vi.mocked(signOut).mockResolvedValue();
    renderWithClient(<Sidebar user={rh} />);

    expect(screen.getByText('Bruno Lima')).toBeInTheDocument();
    expect(screen.getByText('bruno@rh.test')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Sair' }));

    await waitFor(() => expect(browser.assign).toHaveBeenCalledWith('/login'));
    expect(signOut).toHaveBeenCalled();
  });

  it('vai para o login mesmo se o logout falhar', async () => {
    vi.mocked(signOut).mockRejectedValue(new Error('rede'));
    renderWithClient(<Sidebar user={rh} />);

    await userEvent.click(screen.getByRole('button', { name: 'Sair' }));

    await waitFor(() => expect(browser.assign).toHaveBeenCalledWith('/login'));
  });
});
