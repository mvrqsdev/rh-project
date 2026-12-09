import type { AggregateRoot } from '../../src/core/entities/aggregate-root';
import type { DomainEvent } from '../../src/core/events/domain-event';
import type { EventHandler } from '../../src/core/events/event-handler';
import type { JsonObject } from '../../src/core/types/json';

export interface InMemoryOutboxMessage {
  topic: string;
  payload: JsonObject;
  /** Id do agregado: o outbox real entrega em ordem as mensagens de mesma `key`. */
  key: string;
}

// Substituto do outbox (`@nestjs/outbox`) nos testes unitários. Os
// repositórios in-memory de `test/repositories/` recebem uma instância e, no
// save, chamam `add(aggregate)` e depois `aggregate.clearEvents()`, como o
// repositório real faz dentro da transação. O teste confere as mensagens
// gravadas e pode executar o handler com `deliver`.
export class InMemoryOutbox {
  readonly messages: InMemoryOutboxMessage[] = [];

  /** Grava os eventos do agregado. O payload é copiado via JSON, como no outbox real. */
  add(aggregate: AggregateRoot<unknown>): void {
    for (const event of aggregate.domainEvents) {
      this.messages.push({
        topic: event.topic,
        payload: JSON.parse(JSON.stringify(event.payload)) as JsonObject,
        key: aggregate.id.toString(),
      });
    }
  }

  ofTopic<TEvent extends DomainEvent>(
    topic: TEvent['topic'],
  ): InMemoryOutboxMessage[] {
    return this.messages.filter((message) => message.topic === topic);
  }

  /** Executa o handler para cada mensagem gravada do tópico, na ordem. */
  async deliver<TEvent extends DomainEvent>(
    topic: TEvent['topic'],
    handler: EventHandler<TEvent>,
  ): Promise<void> {
    for (const message of this.ofTopic<TEvent>(topic)) {
      await handler.handle({
        topic: message.topic,
        payload: message.payload,
      } as TEvent);
    }
  }
}
