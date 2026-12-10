// @vitest-environment node
import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server';
import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { config, proxy } from '@/proxy';

function request(path: string, { session = false } = {}): NextRequest {
  return new NextRequest(`http://localhost:3000${path}`, {
    headers: session ? { cookie: '__Host-sid=abc' } : {},
  });
}

function redirectTo(response: Response): string | null {
  return response.headers.get('location');
}

describe('proxy', () => {
  it('sem sessão, manda para o login, com a página de volta', () => {
    expect(redirectTo(proxy(request('/')))).toBe('http://localhost:3000/login');
    expect(redirectTo(proxy(request('/usuarios?page=2')))).toBe(
      'http://localhost:3000/login?next=%2Fusuarios%3Fpage%3D2',
    );
  });

  it('com sessão, deixa seguir', () => {
    const response = proxy(request('/usuarios', { session: true }));

    expect(response.headers.get('x-middleware-next')).toBe('1');
  });

  it.each(['/login', '/esqueci-senha', '/redefinir-senha', '/primeiro-acesso'])(
    'abre %s sem sessão',
    (path) => {
      expect(proxy(request(path)).headers.get('x-middleware-next')).toBe('1');
    },
  );

  it.each(['/login', '/esqueci-senha'])(
    'logado, %s vai para o início',
    (path) => {
      expect(redirectTo(proxy(request(path, { session: true })))).toBe(
        'http://localhost:3000/',
      );
    },
  );

  it('logado, o login vai para o ?next=, só deste site', () => {
    expect(
      redirectTo(proxy(request('/login?next=/usuarios', { session: true }))),
    ).toBe('http://localhost:3000/usuarios');
    expect(
      redirectTo(proxy(request('/login?next=//evil.com', { session: true }))),
    ).toBe('http://localhost:3000/');
  });

  it('com ?expired=1, o login abre mesmo com o cookie (sessão que caiu)', () => {
    const response = proxy(
      request('/login?expired=1&next=/usuarios', { session: true }),
    );

    expect(response.headers.get('x-middleware-next')).toBe('1');
  });

  it.each(['/redefinir-senha?token=abc', '/primeiro-acesso?token=abc'])(
    'logado, o link do e-mail %s ainda abre',
    (path) => {
      const response = proxy(request(path, { session: true }));

      expect(response.headers.get('x-middleware-next')).toBe('1');
    },
  );
});

describe('config.matcher', () => {
  it.each(['/', '/login', '/usuarios', '/usuarios/1', '/api'])(
    'executa o proxy em %s',
    (url) => {
      expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true);
    },
  );

  it.each([
    '/api/auth/me',
    '/_next/static/chunks/main.js',
    '/_next/image',
    '/favicon.ico',
    '/logo.png',
    '/icone.svg',
    '/robots.txt',
    '/sitemap.xml',
    '/manifest.webmanifest',
    '/.well-known/security.txt',
  ])('não executa o proxy em %s', (url) => {
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(false);
  });
});
