import type { DomainEvent } from '../events/domain-event';
import { DomainEvents } from '../events/domain-events';
import { Entity } from './entity';

// Agregado: entidade raiz que garante as regras de um conjunto de objetos
// (ex.: a solicitação de documentação e seus documentos). Guarda os eventos
// de domínio que gerou até o repositório persistir e despachá-los.
export abstract class AggregateRoot<Props> extends Entity<Props> {
  private _domainEvents: DomainEvent[] = [];

  get domainEvents(): DomainEvent[] {
    return this._domainEvents;
  }

  protected addDomainEvent(domainEvent: DomainEvent): void {
    this._domainEvents.push(domainEvent);
    DomainEvents.markAggregateForDispatch(this);
  }

  clearEvents(): void {
    this._domainEvents = [];
  }
}
