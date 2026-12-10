import { AsyncLocalStorage } from 'node:async_hooks';
import type { OutboxHandlerContext } from '@nestjs/outbox';
import type { DomainEvent } from '../../core/events/domain-event';
import type { EventHandler } from '../../core/events/event-handler';

/** A entrega do outbox em andamento: quem está processando qual mensagem. */
export interface OutboxDelivery {
  /** Id da mensagem no outbox. É o mesmo em toda reentrega e no requeue. */
  readonly messageId: string;
  /** Nome do consumidor (`@OnOutboxMessage(topic, { consumer })`). */
  readonly consumer: string;
  /** Aborta quando o relay desiste de esperar (`publishTimeout`). */
  readonly signal: AbortSignal;
}

const deliveries = new AsyncLocalStorage<OutboxDelivery>();

/**
 * A entrega do outbox que chamou o código atual, ou `undefined` fora de um
 * consumidor. O `MailerEmailSender` usa para derivar a chave de idempotência
 * do e-mail e deixar o retry com o outbox.
 */
export function currentOutboxDelivery(): OutboxDelivery | undefined {
  return deliveries.getStore();
}

/**
 * Entrega a mensagem do outbox a um handler do `application`, que não conhece
 * o outbox. Cada consumidor da infra é só isto:
 *
 *   @Injectable()
 *   export class OnDocumentRejected {
 *     constructor(private readonly handler: SendDocumentRejectedEmail) {}
 *
 *     @OnOutboxMessage(DOCUMENT_REJECTED, {
 *       consumer: 'documents.send-document-rejected-email',
 *     })
 *     handle(payload: DocumentRejectedEvent['payload'], context: OutboxHandlerContext) {
 *       return deliverToHandler(this.handler, payload, context);
 *     }
 *   }
 *
 * O `consumer` identifica o handler no inbox do outbox: não mude o nome
 * depois de publicado, ou as mensagens antigas parecem novas para ele.
 */
export function deliverToHandler<TEvent extends DomainEvent>(
  handler: EventHandler<TEvent>,
  payload: TEvent['payload'],
  context: OutboxHandlerContext,
): Promise<void> {
  const event = { topic: context.message.topic, payload } as TEvent;
  const delivery: OutboxDelivery = {
    messageId: context.message.id,
    consumer: context.consumer,
    signal: context.signal,
  };

  return deliveries.run(delivery, () => handler.handle(event));
}
