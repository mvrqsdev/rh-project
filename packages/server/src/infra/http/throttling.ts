import { hours, minutes, type ThrottlerModuleOptions } from '@nestjs/throttler';

// Rate limiting das rotas sensíveis (login, esqueci minha senha, reset). Só
// vale onde o controller põe `@UseGuards(ThrottlerGuard)`.
//
// - `default`: por IP e por rota. O IP vem do `X-Forwarded-For` do proxy
//   (`trust proxy`, em `configure-app.ts`).
// - `email`: por endereço, só no esqueci minha senha (as outras rotas pulam
//   com `@SkipThrottle({ email: true })`). Trocar de IP não manda mais
//   e-mails para a mesma pessoa.
//
// O contador fica na memória do processo: com mais de uma instância, cada uma
// conta o seu. Para várias instâncias, troque o storage por um compartilhado
// (Redis).
export const throttlingOptions: ThrottlerModuleOptions = {
  throttlers: [
    { name: 'default', ttl: minutes(1), limit: 10 },
    {
      name: 'email',
      ttl: hours(1),
      limit: 3,
      getTracker: emailTracker,
    },
  ],
  errorMessage: 'Muitas tentativas. Aguarde um pouco e tente de novo.',
};

/** Esqueci minha senha: cada pedido pode mandar um e-mail, então o limite por IP é menor. */
export const FORGOT_PASSWORD_THROTTLE = {
  default: { ttl: minutes(15), limit: 5 },
};

/** O e-mail do corpo, na forma em que o usuário é procurado; sem e-mail, o IP. */
export function emailTracker(request: Record<string, unknown>): string {
  const body = request.body as { email?: unknown } | undefined;
  if (typeof body?.email === 'string') {
    return `email:${body.email.trim().toLowerCase().normalize('NFC')}`;
  }
  return `ip:${String(request.ip)}`;
}
