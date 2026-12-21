import type { MyCompaniesResponse } from '@rh/contracts';
import { QueryClientProvider, useMutation } from '@tanstack/react-query';
import { act, renderHook, screen, waitFor } from '@testing-library/react';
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
  useMyCompanies,
  useSwitchCompany,
} from './active-company';
import { ApiError } from './api/client';
import { getMyCompanies, switchActiveCompany } from './api/me';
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
    // O rascunho de um cadastro era para a empresa anterior.
    expect(listPathAfterCompanyChange('/colaboradores/novo')).toBe(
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
  if (query.isError) return <p role="alert">{query.error.message}</p>;
  if (!query.data) return <p>carregando</p>;
  return <p>{query.data.join(', ')}</p>;
}

const unavailable = () =>
  new ApiError(
    403,
    'A empresa selecionada foi desativada.',
    'ACTIVE_COMPANY_UNAVAILABLE',
  );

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

  it('sem empresa disponível, não busca (o CompanyScope mostra o aviso)', async () => {
    vi.mocked(getMyCompanies).mockResolvedValue({
      companies: [],
      activeCompanyId: null,
    });
    const fetchEmployees = vi.fn();
    renderWithClient(<Employees fetchEmployees={fetchEmployees} />);

    await waitFor(() => expect(getMyCompanies).toHaveBeenCalled());
    expect(fetchEmployees).not.toHaveBeenCalled();
  });

  it('empresa desativada durante o uso: cai na próxima, sem tela de erro', async () => {
    // O server já resolve a próxima empresa no GET /me/companies.
    vi.mocked(getMyCompanies)
      .mockResolvedValueOnce(companies(merya.id))
      .mockResolvedValue(companies(acme.id));
    const fetchEmployees = vi.fn(async (companyId: string) => {
      if (companyId === merya.id) throw unavailable();
      return ['Carla'];
    });
    renderWithClient(<Employees fetchEmployees={fetchEmployees} />);

    expect(await screen.findByText('Carla')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('erro de empresa que continua na mesma empresa: tenta de novo e carrega', async () => {
    // Ex.: a outra aba trocou e destrocou; o GET devolve a mesma empresa.
    vi.mocked(getMyCompanies).mockResolvedValue(companies(merya.id));
    const fetchEmployees = vi
      .fn<(companyId: string) => Promise<string[]>>()
      .mockRejectedValueOnce(
        new ApiError(409, 'A empresa mudou.', 'ACTIVE_COMPANY_CHANGED'),
      )
      .mockResolvedValue(['Bruno']);
    renderWithClient(<Employees fetchEmployees={fetchEmployees} />);

    expect(await screen.findByText('Bruno')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(getMyCompanies).toHaveBeenCalledTimes(2);
  });

  it('recusada de novo depois de buscar a empresa: mostra o erro, sem repetir para sempre', async () => {
    vi.mocked(getMyCompanies).mockResolvedValue(companies(merya.id));
    const fetchEmployees = vi.fn(async () => {
      throw unavailable();
    });
    renderWithClient(<Employees fetchEmployees={fetchEmployees} />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A empresa selecionada foi desativada.',
    );
    expect(fetchEmployees).toHaveBeenCalledTimes(2);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(fetchEmployees).toHaveBeenCalledTimes(2);
  });
});

describe('QueryClient do app', () => {
  function setup() {
    const client = makeQueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    return { client, wrapper };
  }

  it('um envio recusado com 409 de empresa busca a empresa ativa de novo', async () => {
    vi.mocked(getMyCompanies).mockResolvedValue(companies(merya.id));
    const { wrapper } = setup();
    const { result } = renderHook(
      () => ({
        companies: useMyCompanies(),
        save: useMutation({
          mutationFn: async () => {
            throw new ApiError(409, 'x', 'ACTIVE_COMPANY_CHANGED');
          },
        }),
      }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.companies.data).toBeDefined());

    act(() => result.current.save.mutate());

    await waitFor(() => expect(getMyCompanies).toHaveBeenCalledTimes(2));
  });

  it('um 403 sem o code de empresa não busca a empresa de novo', async () => {
    vi.mocked(getMyCompanies).mockResolvedValue(companies(merya.id));
    const { wrapper } = setup();
    const { result } = renderHook(
      () => ({
        companies: useMyCompanies(),
        save: useMutation({
          mutationFn: async () => {
            throw new ApiError(403, 'Só para administradores.');
          },
        }),
      }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.companies.data).toBeDefined());

    act(() => result.current.save.mutate());

    await waitFor(() => expect(result.current.save.isError).toBe(true));
    expect(getMyCompanies).toHaveBeenCalledTimes(1);
  });
});

describe('useSwitchCompany', () => {
  it('uma busca da lista que saiu antes da troca não desfaz a troca', async () => {
    let finishStaleFetch: (value: MyCompaniesResponse) => void = () => {};
    vi.mocked(getMyCompanies)
      .mockResolvedValueOnce(companies(merya.id))
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishStaleFetch = resolve;
          }),
      );
    vi.mocked(switchActiveCompany).mockResolvedValue(companies(acme.id));
    const client = makeQueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(
      () => ({ companies: useMyCompanies(), switchTo: useSwitchCompany() }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.companies.data).toBeDefined());

    // Ex.: voltou para a aba; a busca sai com o cookie ainda na Mérya.
    void client.refetchQueries({ queryKey: MY_COMPANIES_KEY });
    await act(() => result.current.switchTo.mutateAsync(acme.id));
    finishStaleFetch(companies(merya.id));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(client.getQueryData(MY_COMPANIES_KEY)).toEqual(companies(acme.id));
  });

  it('num erro qualquer, busca a lista de novo (a troca pode ter sido feita)', async () => {
    vi.mocked(getMyCompanies)
      .mockResolvedValueOnce(companies(merya.id))
      .mockResolvedValue(companies(acme.id));
    vi.mocked(switchActiveCompany).mockRejectedValue(
      new ApiError(0, 'Sem conexão.'),
    );
    const client = makeQueryClient();
    const { result } = renderHook(
      () => ({ companies: useMyCompanies(), switchTo: useSwitchCompany() }),
      {
        wrapper: ({ children }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      },
    );
    await waitFor(() => expect(result.current.companies.data).toBeDefined());

    await act(() =>
      result.current.switchTo.mutateAsync(acme.id).catch(() => {}),
    );

    await waitFor(() =>
      expect(result.current.companies.data?.activeCompanyId).toBe(acme.id),
    );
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
