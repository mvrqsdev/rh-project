import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonResponse, makeAuthUser, makeUser } from '@/test/utils';
import { browser } from './client';
import {
  changeUserStatus,
  completeFirstAccess,
  listUsers,
  resendFirstAccess,
} from './users';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(browser, 'assign').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  fetchMock.mockReset();
});

describe('api de usuários', () => {
  it('lista com os filtros preenchidos na query string', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ users: [makeUser()], total: 1, page: 2, perPage: 20 }),
    );

    const result = await listUsers({
      page: 2,
      perPage: 20,
      search: 'ana souza',
      status: 'pending',
      companyId: undefined,
    });

    expect(result.total).toBe(1);
    expect(fetchMock.mock.calls[0][0]).toBe(
      '/api/users?page=2&perPage=20&search=ana+souza&status=pending',
    );
  });

  it('muda o status e reenvia o primeiro acesso', async () => {
    const user = makeUser({ status: 'inactive' });
    fetchMock.mockResolvedValueOnce(jsonResponse({ user }));
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));

    await expect(changeUserStatus(user.id, false)).resolves.toEqual(user);
    await resendFirstAccess(user.id);

    expect(fetchMock.mock.calls[0]).toEqual([
      `/api/users/${user.id}/status`,
      expect.objectContaining({ method: 'PATCH', body: '{"isActive":false}' }),
    ]);
    expect(fetchMock.mock.calls[1][0]).toBe(
      `/api/users/${user.id}/resend-first-access`,
    );
  });

  it('primeiro acesso devolve o usuário logado', async () => {
    const user = makeAuthUser({ isAdmin: false });
    fetchMock.mockResolvedValue(jsonResponse({ user }));

    await expect(
      completeFirstAccess({ token: 'abc', password: 'senha-nova-123' }),
    ).resolves.toEqual(user);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/auth/first-access');
  });
});
