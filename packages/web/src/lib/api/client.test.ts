import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { jsonResponse } from '@/test/utils';
import {
  ApiError,
  apiFetch,
  browser,
  expireSession,
  resetSessionExpiry,
} from './client';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(browser, 'assign').mockImplementation(() => {});
  resetSessionExpiry();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  fetchMock.mockReset();
});

describe('apiFetch', () => {
  it('chama /api no próprio web, com o corpo em JSON, e valida a resposta', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ id: 1 }));

    const result = await apiFetch('/companies', {
      method: 'POST',
      body: { name: 'Acme' },
      schema: z.object({ id: z.number() }),
    });

    expect(result).toEqual({ id: 1 });
    expect(fetchMock).toHaveBeenCalledWith('/api/companies', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"name":"Acme"}',
      signal: undefined,
    });
  });

  it('manda FormData como multipart, sem content-type próprio', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ id: 1 }));
    const form = new FormData();
    form.append('logo', new File(['png'], 'logo.png', { type: 'image/png' }));

    await apiFetch('/companies/c1/logo', { method: 'PUT', body: form });

    expect(fetchMock).toHaveBeenCalledWith('/api/companies/c1/logo', {
      method: 'PUT',
      headers: undefined,
      body: form,
      signal: undefined,
    });
  });

  it('GET sem corpo nem content-type; sem schema, ignora a resposta', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    await expect(apiFetch('/auth/logout')).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/logout', {
      method: 'GET',
      headers: undefined,
      body: undefined,
      signal: undefined,
    });
  });

  it('manda a empresa que a tela mostra no cabeçalho X-Active-Company', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    await apiFetch('/employees', {
      method: 'POST',
      body: { name: 'Acme' },
      activeCompanyId: 'c1',
    });

    expect(fetchMock).toHaveBeenCalledWith('/api/employees', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'X-Active-Company': 'c1',
      },
      body: '{"name":"Acme"}',
      signal: undefined,
    });
  });

  it('recusa uma resposta fora do contrato', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ id: 'x' }));

    await expect(
      apiFetch('/x', { schema: z.object({ id: z.number() }) }),
    ).rejects.toThrow();
  });

  it('usa a mensagem do server nos erros 4xx', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ statusCode: 409, message: 'E-mail em uso.' }, 409),
    );
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        { statusCode: 400, message: ['name must be a string'] },
        400,
      ),
    );
    fetchMock.mockResolvedValueOnce(new Response('oops', { status: 404 }));

    await expect(apiFetch('/x')).rejects.toEqual(
      new ApiError(409, 'E-mail em uso.'),
    );
    await expect(apiFetch('/x')).rejects.toEqual(
      new ApiError(400, 'name must be a string'),
    );
    await expect(apiFetch('/x')).rejects.toEqual(
      new ApiError(404, 'A requisição falhou (404).'),
    );
  });

  it('guarda o code do erro, quando o server manda', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        {
          statusCode: 403,
          error: 'Forbidden',
          code: 'ACTIVE_COMPANY_UNAVAILABLE',
          message: 'A empresa selecionada foi desativada.',
        },
        403,
      ),
    );

    await expect(apiFetch('/x')).rejects.toMatchObject({
      status: 403,
      code: 'ACTIVE_COMPANY_UNAVAILABLE',
      message: 'A empresa selecionada foi desativada.',
    });
  });

  it('troca as mensagens em inglês de 429 e 5xx', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ message: 'ThrottlerException: Too Many Requests' }, 429),
    );
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ message: 'Internal server error' }, 500),
    );

    await expect(apiFetch('/x')).rejects.toMatchObject({
      status: 429,
      message: 'Muitas tentativas seguidas. Aguarde um minuto e tente de novo.',
    });
    await expect(apiFetch('/x')).rejects.toMatchObject({
      status: 500,
      message: 'O servidor teve um problema. Tente de novo em instantes.',
    });
  });

  it('falha de rede vira ApiError com status 0', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(apiFetch('/x')).rejects.toMatchObject({ status: 0 });
  });

  it('401: apaga o cookie pelo logout e vai para o login, voltando depois', async () => {
    window.history.replaceState(null, '', '/usuarios?page=2');
    fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'x' }, 401));
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));

    await expect(apiFetch('/users')).rejects.toMatchObject({ status: 401 });

    expect(fetchMock).toHaveBeenLastCalledWith('/api/auth/logout', {
      method: 'POST',
    });
    expect(browser.assign).toHaveBeenCalledWith(
      '/login?expired=1&next=%2Fusuarios%3Fpage%3D2',
    );
  });

  it('401 com onUnauthorized: throw só lança o erro', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ message: 'E-mail ou senha inválidos.' }, 401),
    );

    await expect(
      apiFetch('/auth/login', { method: 'POST', onUnauthorized: 'throw' }),
    ).rejects.toEqual(new ApiError(401, 'E-mail ou senha inválidos.'));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(browser.assign).not.toHaveBeenCalled();
  });
});

describe('expireSession', () => {
  it('navega uma vez só, com vários 401 ao mesmo tempo', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    await Promise.all([expireSession(), expireSession()]);

    expect(browser.assign).toHaveBeenCalledTimes(1);
  });

  it('vai para o login mesmo sem resposta do logout', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    await expireSession();

    expect(browser.assign).toHaveBeenCalledTimes(1);
  });
});
