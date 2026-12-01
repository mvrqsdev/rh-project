import type { DomainEvent } from '../events/domain-event';
import { Entity } from './entity';

// Agregado: entidade raiz que garante as regras de um conjunto de objetos
// (ex.: a solicitação de documentação e seus documentos). Guarda os eventos
// de domínio que gerou até o repositório persistir e chamar
// `DomainEvents.dispatchEventsForAggregate(aggregate)`.
export abstract class AggregateRoot<Props> extends Entity<Props> {
  private _domainEvents: DomainEvent[] = [];

  get domainEvents(): readonly DomainEvent[] {
    return this._domainEvents;
  }

  protected addDomainEvent(domainEvent: DomainEvent): void {
    this._domainEvents.push(domainEvent);
  }

  clearEvents(): void {
    this._domainEvents = [];
  }
}
