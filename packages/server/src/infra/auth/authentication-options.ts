import type { AuthenticationModuleOptions } from '@nestjs/authentication';
import type { Env } from '../env/env';

// Página do web que recebe `?token=…`, pede a senha nova e faz o POST.
export const PASSWORD_RESET_PATH = '/redefinir-senha';

// Página do web que recebe o link de primeiro acesso (`?token=…`), pede a
// senha e faz o POST.
export const FIRST_ACCESS_PATH = '/primeiro-acesso';

/** O link de primeiro acesso que vai no e-mail. */
export function firstAccessUrl(webUrl: string, token: string): string {
  const url = new URL(FIRST_ACCESS_PATH, webUrl);
  url.searchParams.set('token', token);
  return url.toString();
}

// Configuração do `@nestjs/authentication`.
//
// - Sessão no servidor, no cookie `__Host-sid` (httpOnly, Secure,
//   SameSite=Lax). Dura no máximo 7 dias e cai depois de 1 dia sem uso. O
//   `Secure` vale em http://localhost também: os navegadores aceitam.
// - O web roda em outra origem (`WEB_URL`), confiável para POST com o cookie.
// - Reset de senha: links de 1h, de uso único (padrão do pacote).
// - Sem `accessToken`: JWT e refresh tokens ficam para o app mobile.
export function authenticationOptions(
  env: Pick<Env, 'WEB_URL'>,
): AuthenticationModuleOptions {
  return {
    session: {
      absoluteTtl: '7d',
      idleTtl: '1d',
      trustedOrigins: [env.WEB_URL],
      metadata: (request) => ({
        userAgent: request.headers['user-agent'] ?? null,
        ip: request.ip ?? null,
      }),
    },
    passwordReset: {
      url: new URL(PASSWORD_RESET_PATH, env.WEB_URL).toString(),
      ttl: '1h',
    },
  };
}
