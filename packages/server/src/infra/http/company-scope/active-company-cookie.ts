import type { Request, Response } from 'express';

// A empresa ativa do navegador: um cookie httpOnly do server, como o da
// sessão. Todas as abas ficam na mesma empresa, e cada navegador tem a sua.
// O cookie só guarda a escolha: o `CompanyScopeGuard` confere vínculo e
// status a cada requisição, então trocar o valor dele não dá acesso a nada.
//
// `__Host-`: Secure, Path=/ e sem Domain, como o `__Host-sid` (os
// navegadores aceitam Secure em http://localhost).
export const ACTIVE_COMPANY_COOKIE = '__Host-company';

// Mais que a sessão (no máximo 7 dias): enquanto houver sessão, há cookie. O
// GET /me/companies grava de novo se ele faltar.
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

const ATTRIBUTES = {
  httpOnly: true,
  secure: true,
  sameSite: 'lax',
  path: '/',
} as const;

/** O id da empresa selecionada neste navegador, se houver. */
export function readActiveCompanyCookie(request: Request): string | undefined {
  const header = request.headers.cookie;
  if (!header) return undefined;

  // A primeira ocorrência vale, como os navegadores mandam.
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator === -1) continue;
    if (trimSpaces(part.slice(0, separator)) !== ACTIVE_COMPANY_COOKIE) {
      continue;
    }
    return trimSpaces(part.slice(separator + 1)) || undefined;
  }
  return undefined;
}

// Só espaço e tab (RFC 6265), como o leitor do `@nestjs/authentication`.
// O `trim()` tiraria também U+00A0 e U+FEFF: um subdomínio irmão poderia
// gravar `\u00A0__Host-company`, que o navegador guarda como um cookie comum
// (sem as regras do prefixo), e ele seria lido como o nosso.
function trimSpaces(value: string): string {
  return value.replace(/^[ \t]+|[ \t]+$/g, '');
}

/** Grava a empresa ativa, ou apaga o cookie com `null`. */
export function writeActiveCompanyCookie(
  response: Response,
  companyId: string | null,
): void {
  if (companyId) {
    response.cookie(ACTIVE_COMPANY_COOKIE, companyId, {
      ...ATTRIBUTES,
      maxAge: MAX_AGE_MS,
    });
  } else {
    response.clearCookie(ACTIVE_COMPANY_COOKIE, ATTRIBUTES);
  }
}
