import type { DomainEvent } from './domain-event';

// Reação a um evento de domínio (ex.: enviar e-mail quando um documento é
// recusado). Fica no `application` do contexto e não conhece o outbox: a infra
// liga o handler como consumidor (`@OnOutboxMessage(topic, { consumer })`) e
// chama `handle` com o tópico e o payload da mensagem entregue.
//
// A entrega é "pelo menos uma vez": o mesmo evento pode chegar de novo, então
// o handler precisa tolerar repetição (o inbox do outbox ajuda nisso).
export interface EventHandler<TEvent extends DomainEvent = DomainEvent> {
  handle(event: TEvent): Promise<void>;
}
