import type { AggregateRoot } from '../entities/aggregate-root';
import type { UniqueEntityID } from '../entities/unique-entity-id';
import type { DomainEvent } from './domain-event';

type DomainEventCallback = (event: DomainEvent) => unknown;

// Registro global de handlers e despacho de eventos de domínio.
//
// Fluxo:
// 1. O agregado chama `addDomainEvent`, que marca o agregado para despacho.
// 2. O repositório salva o agregado e, só se der certo, chama
//    `DomainEvents.dispatchEventsForAggregate(aggregate.id)`.
// 3. Cada evento é entregue aos callbacks registrados para a classe dele, e a
//    lista de eventos do agregado é limpa.
//
// Os callbacks são chamados sem `await`: um handler assíncrono (ex.: enfileirar
// e-mail) não atrasa nem derruba o save. Ele deve tratar os próprios erros.
export class DomainEvents {
  private static handlersMap: Record<string, DomainEventCallback[]> = {};
  private static markedAggregates: AggregateRoot<unknown>[] = [];

  static markAggregateForDispatch(aggregate: AggregateRoot<unknown>): void {
    if (!this.findMarkedAggregateByID(aggregate.id)) {
      this.markedAggregates.push(aggregate);
    }
  }

  static dispatchEventsForAggregate(id: UniqueEntityID): void {
    const aggregate = this.findMarkedAggregateByID(id);
    if (!aggregate) return;

    for (const event of aggregate.domainEvents) {
      this.dispatch(event);
    }
    aggregate.clearEvents();
    this.removeAggregateFromMarkedDispatchList(aggregate);
  }

  static register(callback: DomainEventCallback, eventClassName: string): void {
    this.handlersMap[eventClassName] ??= [];
    this.handlersMap[eventClassName].push(callback);
  }

  /** Para testes: remove todos os handlers registrados. */
  static clearHandlers(): void {
    this.handlersMap = {};
  }

  /** Para testes: esquece os agregados marcados para despacho. */
  static clearMarkedAggregates(): void {
    this.markedAggregates = [];
  }

  private static dispatch(event: DomainEvent): void {
    const handlers = this.handlersMap[event.constructor.name] ?? [];
    for (const handler of handlers) {
      void handler(event);
    }
  }

  private static findMarkedAggregateByID(
    id: UniqueEntityID,
  ): AggregateRoot<unknown> | undefined {
    return this.markedAggregates.find((aggregate) => aggregate.id.equals(id));
  }

  private static removeAggregateFromMarkedDispatchList(
    aggregate: AggregateRoot<unknown>,
  ): void {
    this.markedAggregates = this.markedAggregates.filter(
      (marked) => !marked.equals(aggregate),
    );
  }
}
