import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonResponse, uuid } from '@/test/utils';
import { getMyCompanies, switchActiveCompany } from './me';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe('api de /me', () => {
  const company = { id: uuid(), name: 'Mérya', logoUrl: null };
  const response = { companies: [company], activeCompanyId: company.id };

  it('busca as empresas do seletor', async () => {
    fetchMock.mockResolvedValue(jsonResponse(response));

    await expect(getMyCompanies()).resolves.toEqual(response);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/me/companies');
  });

  it('troca a empresa ativa pelo PUT', async () => {
    fetchMock.mockResolvedValue(jsonResponse(response));

    await expect(switchActiveCompany(company.id)).resolves.toEqual(response);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/me/active-company');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: 'PUT',
      body: JSON.stringify({ companyId: company.id }),
    });
  });
});
