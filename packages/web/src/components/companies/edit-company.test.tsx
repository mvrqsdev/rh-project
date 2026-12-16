import { screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/client';
import { getCompany } from '@/lib/api/companies';
import { clearFlash, setFlash } from '@/lib/flash';
import { makeAuthUser, makeCompany, renderWithClient } from '@/test/utils';
import { EditCompany } from './edit-company';

const company = makeCompany({ name: 'Mérya', cnpj: '11222333000181' });

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: company.id }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), bfcacheId: 'nav-1' }),
}));
vi.mock('@/lib/api/companies', () => ({
  getCompany: vi.fn(),
  createCompany: vi.fn(),
  updateCompany: vi.fn(),
  uploadCompanyLogo: vi.fn(),
}));

const me = makeAuthUser();

beforeEach(() => {
  clearFlash();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('EditCompany', () => {
  it('carrega a empresa, com o CNPJ formatado no título', async () => {
    vi.mocked(getCompany).mockResolvedValue(company);
    renderWithClient(<EditCompany />, { session: me });

    expect(await screen.findByRole('heading', { name: 'Mérya' })).toBeVisible();
    expect(screen.getByText('CNPJ 11.222.333/0001-81')).toBeVisible();
    expect(screen.getByLabelText('Nome')).toHaveValue('Mérya');
  });

  it('mostra o aviso deixado para esta empresa', async () => {
    vi.mocked(getCompany).mockResolvedValue(company);
    setFlash(
      `/empresas/${company.id}`,
      'Mérya foi cadastrada, mas a logo não foi enviada.',
      'error',
    );
    renderWithClient(<EditCompany />, { session: me });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Mérya foi cadastrada, mas a logo não foi enviada.',
    );
  });

  it('não mostra aviso deixado para outra página', async () => {
    vi.mocked(getCompany).mockResolvedValue(company);
    setFlash('/empresas', 'Alfa foi cadastrada.');
    renderWithClient(<EditCompany />, { session: me });

    await screen.findByRole('heading', { name: 'Mérya' });
    expect(screen.queryByText('Alfa foi cadastrada.')).not.toBeInTheDocument();
  });

  it('empresa que não existe', async () => {
    vi.mocked(getCompany).mockRejectedValue(
      new ApiError(404, 'Empresa não encontrada.'),
    );
    renderWithClient(<EditCompany />, { session: me });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Empresa não encontrada.',
    );
    expect(
      screen.getByRole('link', { name: 'Voltar para as empresas' }),
    ).toHaveAttribute('href', '/empresas');
  });
});
