import type { MyCompaniesResponse } from '@rh/contracts';
import { QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithClient, uuid } from '@/test/utils';
import {
  companyKey,
  isActiveCompanyError,
  listPathAfterCompanyChange,
  MY_COMPANIES_KEY,
  useCompanyQuery,
  useFollowActiveCompany,
} from './active-company';
import { ApiError } from './api/client';
import { getMyCompanies } from './api/me';
import { makeQueryClient } from './query-client';

const router = vi.hoisted(() => ({ replace: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('./api/me', () => ({
  getMyCompanies: vi.fn(),
  switchActiveCompany: vi.fn(),
}));

const merya = { id: uuid(), name: 'Mérya', logoUrl: null };
const acme = { id: uuid(), name: 'Acme', logoUrl: null };

function companies(activeCompanyId: string | null): MyCompaniesResponse {
  return { companies: [acme, merya], activeCompanyId };
}

beforeEach(() => {
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('listPathAfterCompanyChange', () => {
  it('numa página de registro do RH, volta para a listagem da seção', () => {
    expect(listPathAfterCompanyChange('/colaboradores/123')).toBe(
      '/colaboradores',
    );
    expect(listPathAfterCompanyChange('/colaboradores/123/editar')).toBe(
      '/colaboradores',
    );
  });

  it('fica nas listagens, no início e na administração', () => {
    expect(listPathAfterCompanyChange('/')).toBeNull();
    expect(listPathAfterCompanyChange('/colaboradores')).toBeNull();
    expect(listPathAfterCompanyChange('/empresas/123')).toBeNull();
    expect(listPathAfterCompanyChange('/usuarios/123')).toBeNull();
  });
});

describe('isActiveCompanyError', () => {
  it('reconhece o 403 e o 409 de empresa pelo code', () => {
    expect(
      isActiveCompanyError(
        new ApiError(403, 'x', 'ACTIVE_COMPANY_UNAVAILABLE'),
      ),
    ).toBe(true);
    expect(
      isActiveCompanyError(new ApiError(409, 'x', 'ACTIVE_COMPANY_CHANGED')),
    ).toBe(true);
    expect(isActiveCompanyError(new ApiError(403, 'x'))).toBe(false);
    expect(isActiveCompanyError(new Error('x'))).toBe(false);
  });
});

/** Uma tela do RH: a lista de colaboradores da empresa ativa. */
function Employees({
  fetchEmployees,
}: {
  fetchEmployees: (companyId: string) => Promise<string[]>;
}) {
  const query = useCompanyQuery(['employees'], ({ companyId }) =>
    fetchEmployees(companyId),
  );
  if (query.isError && !isActiveCompanyError(query.error)) {
    return <p role="alert">erro</p>;
  }
  if (!query.data) return <p>carregando</p>;
  return <p>{query.data.join(', ')}</p>;
}

describe('useCompanyQuery', () => {
  it('busca na empresa ativa e, trocando de empresa, busca na nova', async () => {
    vi.mocked(getMyCompanies).mockResolvedValue(companies(merya.id));
    const fetchEmployees = vi.fn(async (companyId: string) =>
      companyId === merya.id ? ['Bruno'] : ['Carla'],
    );
    const { client } = renderWithClient(
      <Employees fetchEmployees={fetchEmployees} />,
    );

    expect(await screen.findByText('Bruno')).toBeInTheDocument();

    act(() => client.setQueryData(MY_COMPANIES_KEY, companies(acme.id)));

    expect(await screen.findByText('Carla')).toBeInTheDocument();
    expect(fetchEmployees.mock.calls).toEqual([[merya.id], [acme.id]]);
  });

  it('sem empresa disponível, não busca', async () => {
    vi.mocked(getMyCompanies).mockResolvedValue({
      companies: [],
      activeCompanyId: null,
    });
    const fetchEmployees = vi.fn();
    renderWithClient(<Employees fetchEmployees={fetchEmployees} />);

    await waitFor(() => expect(getMyCompanies).toHaveBeenCalled());
    expect(screen.getByText('carregando')).toBeInTheDocument();
    expect(fetchEmployees).not.toHaveBeenCalled();
  });

  it('empresa desativada durante o uso: cai na próxima, sem tela de erro', async () => {
    // O server já resolve a próxima empresa no GET /me/companies.
    vi.mocked(getMyCompanies)
      .mockResolvedValueOnce(companies(merya.id))
      .mockResolvedValueOnce(companies(acme.id));
    const fetchEmployees = vi.fn(async (companyId: string) => {
      if (companyId === merya.id) {
        throw new ApiError(
          403,
          'A empresa selecionada foi desativada.',
          'ACTIVE_COMPANY_UNAVAILABLE',
        );
      }
      return ['Carla'];
    });
    // O QueryClient do app, que trata o erro de empresa.
    const client = makeQueryClient();
    render(<Employees fetchEmployees={fetchEmployees} />, {
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });

    expect(await screen.findByText('Carla')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(getMyCompanies).toHaveBeenCalledTimes(2);
  });
});

describe('useFollowActiveCompany', () => {
  function setup(pathname: string) {
    window.history.replaceState(null, '', pathname);
    vi.mocked(getMyCompanies).mockResolvedValue(companies(merya.id));
    const client = makeQueryClient();
    client.setQueryData(companyKey(merya.id, 'employees'), ['Bruno']);
    client.setQueryData(companyKey(acme.id, 'employees'), ['Carla']);
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    renderHook(() => useFollowActiveCompany(), { wrapper });
    return client;
  }

  it('na primeira empresa que chega, não faz nada', async () => {
    const client = setup('/colaboradores/123');

    await waitFor(() =>
      expect(client.getQueryData(MY_COMPANIES_KEY)).toBeDefined(),
    );

    expect(router.replace).not.toHaveBeenCalled();
    expect(client.getQueryData(companyKey(acme.id, 'employees'))).toEqual([
      'Carla',
    ]);
  });

  it('trocando de empresa: apaga o cache das outras e volta para a listagem', async () => {
    const client = setup('/colaboradores/123');
    await waitFor(() =>
      expect(client.getQueryData(MY_COMPANIES_KEY)).toBeDefined(),
    );

    act(() => client.setQueryData(MY_COMPANIES_KEY, companies(acme.id)));

    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith('/colaboradores'),
    );
    expect(
      client.getQueryData(companyKey(merya.id, 'employees')),
    ).toBeUndefined();
    expect(client.getQueryData(companyKey(acme.id, 'employees'))).toEqual([
      'Carla',
    ]);
  });

  it('trocando de empresa numa listagem, fica nela', async () => {
    const client = setup('/colaboradores');
    await waitFor(() =>
      expect(client.getQueryData(MY_COMPANIES_KEY)).toBeDefined(),
    );

    act(() => client.setQueryData(MY_COMPANIES_KEY, companies(acme.id)));

    await waitFor(() =>
      expect(
        client.getQueryData(companyKey(merya.id, 'employees')),
      ).toBeUndefined(),
    );
    expect(router.replace).not.toHaveBeenCalled();
  });
});
