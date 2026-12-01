import type { UniqueEntityID } from '../entities/unique-entity-id';

// Algo que aconteceu no domínio (ex.: documento recusado). O agregado cria o
// evento com `addDomainEvent`, e o repositório despacha depois de salvar.
export interface DomainEvent {
  occurredAt: Date;
  getAggregateId(): UniqueEntityID;
}
