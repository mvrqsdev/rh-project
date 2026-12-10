import type { OutboxModuleOptions } from '@nestjs/outbox';
import type { Env } from '../env/env';

// Configuração do outbox. O store (PostgreSQL, pelo Prisma) é registrado no
// DatabaseModule.
//
// - Relay: busca mensagens a cada 1s, e na hora quando o repositório chama
//   `outbox.notify()` depois do commit. Uma entrega que passa de 30s conta
//   como falha (o envio de e-mail recebe o `signal` e é abortado).
// - Retry: 12 tentativas, esperando de 10s, dobrando até 10min (com jitter).
//   Cobre cerca de 1h de SMTP fora do ar. Depois disso, ou com um erro
//   permanente, a mensagem vai para dead letter (`OutboxDeadLetters`).
export function outboxOptions(
  env: Pick<Env, 'OUTBOX_RELAY'>,
): OutboxModuleOptions {
  return {
    relay: {
      enabled: env.OUTBOX_RELAY === 'on',
      pollInterval: '1s',
      lease: '1m',
      publishTimeout: '30s',
    },
    retry: {
      attempts: 12,
      backoff: { delay: '10s', maxDelay: '10m' },
    },
  };
}
