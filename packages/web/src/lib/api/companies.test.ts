import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonResponse, makeCompany } from '@/test/utils';
import { listAllCompanies } from './companies';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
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
