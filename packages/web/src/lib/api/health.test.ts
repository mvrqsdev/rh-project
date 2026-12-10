import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchHealth } from './health';

function respondWith(body: unknown, status = 200) {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      }),
    ),
  );
}

describe('fetchHealth', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('devolve a resposta validada pelo contrato', async () => {
    respondWith({ success: true, date: '2026-12-09T15:00:00.000Z' });

    await expect(fetchHealth('http://localhost:4000')).resolves.toEqual({
      success: true,
      date: '2026-12-09T15:00:00.000Z',
    });
    expect(fetch).toHaveBeenCalledWith(
      new URL('http://localhost:4000/health'),
      undefined,
    );
  });

  it('recusa uma resposta fora do contrato', async () => {
    respondWith({ ok: true });

    await expect(fetchHealth('http://localhost:4000')).rejects.toThrow();
  });

  it('recusa um status de erro', async () => {
    respondWith({}, 503);

    await expect(fetchHealth('http://localhost:4000')).rejects.toThrow(
      'GET /health respondeu 503.',
    );
  });
});
