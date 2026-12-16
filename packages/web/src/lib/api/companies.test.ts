import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonResponse, makeCompany } from '@/test/utils';
import {
  changeCompanyStatus,
  createCompany,
  listAllCompanies,
  listCompanies,
  uploadCompanyLogo,
} from './companies';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe('api de empresas', () => {
  it('lista com os filtros preenchidos na query string', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        companies: [makeCompany()],
        total: 1,
        page: 2,
        perPage: 20,
      }),
    );

    const result = await listCompanies({
      page: 2,
      perPage: 20,
      name: 'mérya rh',
      status: 'inactive',
    });

    expect(result.total).toBe(1);
    expect(fetchMock.mock.calls[0][0]).toBe(
      '/api/companies?page=2&perPage=20&name=m%C3%A9rya+rh&status=inactive',
    );
  });

  it('cadastra com nome e CNPJ em JSON', async () => {
    const company = makeCompany();
    fetchMock.mockResolvedValue(jsonResponse({ company }, 201));

    await expect(
      createCompany({ name: 'Mérya', cnpj: '11.222.333/0001-81' }),
    ).resolves.toEqual(company);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: 'POST',
      body: '{"name":"Mérya","cnpj":"11.222.333/0001-81"}',
    });
  });

  it('ativa e desativa pelo PATCH de status', async () => {
    const company = makeCompany({ isActive: false });
    fetchMock.mockResolvedValue(jsonResponse({ company }));

    await changeCompanyStatus(company.id, false);

    expect(fetchMock.mock.calls[0][0]).toBe(
      `/api/companies/${company.id}/status`,
    );
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: 'PATCH',
      body: '{"isActive":false}',
    });
  });

  it('envia a logo em multipart, no campo logo', async () => {
    const company = makeCompany({ logoUrl: 'https://s3.test/logo.png' });
    fetchMock.mockResolvedValue(jsonResponse({ company }));
    const logo = new File(['png'], 'logo.png', { type: 'image/png' });

    await expect(uploadCompanyLogo(company.id, logo)).resolves.toEqual(company);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`/api/companies/${company.id}/logo`);
    expect(init?.method).toBe('PUT');
    const body = init?.body as FormData;
    expect(body).toBeInstanceOf(FormData);
    expect(body.get('logo')).toBe(logo);
  });
});

describe('listAllCompanies', () => {
  it('busca página a página até ter todas', async () => {
    const [a, b, c] = [makeCompany(), makeCompany(), makeCompany()];
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ companies: [a, b], total: 3, page: 1, perPage: 100 }),
    );
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ companies: [c], total: 3, page: 2, perPage: 100 }),
    );

    await expect(listAllCompanies()).resolves.toEqual([a, b, c]);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      '/api/companies?page=1&perPage=100',
      '/api/companies?page=2&perPage=100',
    ]);
  });

  it('para numa página vazia', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ companies: [], total: 5, page: 1, perPage: 100 }),
    );

    await expect(listAllCompanies()).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
