const ORIGIN = 'http://web.invalid';

/**
 * Para onde ir depois do login (`?next=`). Só aceita um caminho deste site:
 * `//outro.com` e `https://outro.com` viram `/`, senão o link do login
 * serviria para mandar alguém a outro site (open redirect).
 */
export function safeNextPath(next: string | null | undefined): string {
  if (!next?.startsWith('/') || next.startsWith('//') || next.includes('\\')) {
    return '/';
  }

  const url = new URL(next, ORIGIN);
  if (url.origin !== ORIGIN || url.pathname === '/login') return '/';
  return `${url.pathname}${url.search}${url.hash}`;
}
