import { type NextRequest, NextResponse } from 'next/server';
import { safeNextPath } from './lib/auth/next-path';
import { SESSION_COOKIE } from './lib/auth/session-cookie';

/** Páginas abertas sem sessão (links dos e-mails incluídos). */
const PUBLIC_PATHS = [
  '/login',
  '/esqueci-senha',
  '/redefinir-senha',
  '/primeiro-acesso',
];

/**
 * Páginas só para quem não está logado: logado, vai para o `?next=` ou o
 * início. Com `?expired=1` (o web viu a sessão cair), o login abre mesmo com
 * o cookie: ele pode ser de uma sessão que já não vale.
 */
const GUEST_ONLY_PATHS = ['/login', '/esqueci-senha'];

// Proteção de rotas otimista: olha só se o cookie de sessão existe. Quem
// decide se a sessão vale é o server, a cada requisição; com o cookie de uma
// sessão que já caiu, a primeira chamada à API leva 401 e o cliente
// (`lib/api/client.ts`) apaga o cookie e manda para o login.
export function proxy(request: NextRequest) {
  const { pathname, search, searchParams } = request.nextUrl;
  const hasSession = request.cookies.has(SESSION_COOKIE);

  if (PUBLIC_PATHS.includes(pathname)) {
    if (
      hasSession &&
      GUEST_ONLY_PATHS.includes(pathname) &&
      !searchParams.has('expired')
    ) {
      const next = safeNextPath(searchParams.get('next'));
      return NextResponse.redirect(new URL(next, request.url));
    }
    return NextResponse.next();
  }

  if (!hasSession) {
    const login = new URL('/login', request.url);
    if (pathname !== '/')
      login.searchParams.set('next', `${pathname}${search}`);
    return NextResponse.redirect(login);
  }

  return NextResponse.next();
}

export const config = {
  // Fora: a API (repassada ao server pelo rewrite), os arquivos do Next, os
  // arquivos estáticos e os que robôs e navegadores pedem sozinhos.
  matcher: [
    '/((?!api/|_next/static|_next/image|\\.well-known/|favicon\\.ico|robots\\.txt|sitemap\\.xml|manifest\\.webmanifest|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)',
  ],
};
