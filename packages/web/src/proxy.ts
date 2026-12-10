import { type NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE } from './lib/auth/session-cookie';

/** Páginas abertas sem sessão (links dos e-mails incluídos). */
const PUBLIC_PATHS = ['/login', '/esqueci-senha', '/redefinir-senha'];

/** Páginas só para quem não está logado: logado, vai para o início. */
const GUEST_ONLY_PATHS = ['/login', '/esqueci-senha'];

// Proteção de rotas otimista: olha só se o cookie de sessão existe. Quem
// decide se a sessão vale é o server, a cada requisição; com o cookie de uma
// sessão que já caiu, a primeira chamada à API leva 401 e o cliente
// (`lib/api/client.ts`) apaga o cookie e manda para o login.
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hasSession = request.cookies.has(SESSION_COOKIE);

  if (PUBLIC_PATHS.includes(pathname)) {
    if (hasSession && GUEST_ONLY_PATHS.includes(pathname)) {
      return NextResponse.redirect(new URL('/', request.url));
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
  // Fora: a API (repassada ao server pelo rewrite), os arquivos do Next e os
  // arquivos estáticos da pasta public.
  matcher: [
    '/((?!api/|_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)',
  ],
};
