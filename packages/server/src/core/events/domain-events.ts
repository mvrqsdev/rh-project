import type { AggregateRoot } from '../entities/aggregate-root';
import type { DomainEvent } from './domain-event';

export type DomainEventClass<T extends DomainEvent> = new (...args: any[]) => T;

export type DomainEventCallback<T extends DomainEvent> = (event: T) => unknown;

type ErrorHandler = (error: unknown, event: DomainEvent) => void;

// Registro global de handlers e despacho de eventos de domínio.
//
// Fluxo:
// 1. O agregado chama `addDomainEvent`, que guarda o evento no próprio agregado.
// 2. O repositório salva o agregado e, só se der certo, chama
//    `DomainEvents.dispatchEventsForAggregate(aggregate)`.
// 3. Os eventos são retirados do agregado e entregues aos callbacks
//    registrados para a classe de cada evento.
//
// Os handlers são registrados pela CLASSE do evento (não pelo nome), então
// eventos homônimos de contextos diferentes não se misturam.
//
// Um handler que lança erro ou rejeita não interrompe os outros nem o save: o
// erro vai para `onHandlerError` (por padrão, `console.error`). Os callbacks
// são chamados sem `await`; um handler assíncrono (ex.: enfileirar e-mail)
// não atrasa a resposta.
export class DomainEvents {
  private static readonly handlers = new Map<
    DomainEventClass<DomainEvent>,
    DomainEventCallback<DomainEvent>[]
  >();

  static onHandlerError: ErrorHandler = (error, event) => {
    // A infra pode trocar por um logger (ex.: Logger do Nest).
    // eslint-disable-next-line no-console
    console.error(
      `Erro no handler do evento ${event.constructor.name}:`,
      error,
    );
  };

  static register<T extends DomainEvent>(
    eventClass: DomainEventClass<T>,
    callback: DomainEventCallback<T>,
  ): void {
    const callbacks = this.handlers.get(eventClass) ?? [];
    callbacks.push(callback as DomainEventCallback<DomainEvent>);
    this.handlers.set(eventClass, callbacks);
  }

  static dispatchEventsForAggregate(aggregate: AggregateRoot<unknown>): void {
    // Copia e limpa antes de despachar: um evento gerado por um handler
    // durante o despacho fica no agregado para o próximo save.
    const events = [...aggregate.domainEvents];
    aggregate.clearEvents();

    for (const event of events) {
      this.dispatch(event);
    }
  }

  /** Para testes: remove todos os handlers registrados. */
  static clearHandlers(): void {
    this.handlers.clear();
  }

  private static dispatch(event: DomainEvent): void {
    const callbacks =
      this.handlers.get(event.constructor as DomainEventClass<DomainEvent>) ??
      [];

    for (const callback of callbacks) {
      try {
        const result = callback(event);
        if (result instanceof Promise) {
          result.catch((error: unknown) => this.onHandlerError(error, event));
        }
      } catch (error) {
        this.onHandlerError(error, event);
      }
    }
  }
}
