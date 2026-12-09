import { minutes, type ThrottlerModuleOptions } from '@nestjs/throttler';

// Rate limiting das rotas sensíveis (login, esqueci minha senha, reset), por
// IP e por rota. Só vale onde o controller põe `@UseGuards(ThrottlerGuard)`.
//
// O contador fica na memória do processo: com mais de uma instância, cada uma
// conta o seu. Para várias instâncias, troque o storage por um compartilhado
// (Redis).
export const throttlingOptions: ThrottlerModuleOptions = {
  throttlers: [{ name: 'default', ttl: minutes(1), limit: 10 }],
  errorMessage: 'Muitas tentativas. Aguarde um pouco e tente de novo.',
};

/** Esqueci minha senha: cada pedido pode mandar um e-mail, então o limite é menor. */
export const FORGOT_PASSWORD_THROTTLE = {
  default: { ttl: minutes(15), limit: 5 },
};
