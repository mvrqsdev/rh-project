import { AggregateRoot } from '../entities/aggregate-root';
import { UniqueEntityID } from '../entities/unique-entity-id';
import type { DomainEvent } from './domain-event';
import { DomainEvents } from './domain-events';

class RequestCreatedEvent implements DomainEvent {
  public ocurredAt = new Date();

  constructor(public readonly request: CustomRequest) {}

  getAggregateId(): UniqueEntityID {
    return this.request.id;
  }
}

class RequestCanceledEvent implements DomainEvent {
  public ocurredAt = new Date();

  constructor(public readonly request: CustomRequest) {}

  getAggregateId(): UniqueEntityID {
    return this.request.id;
  }
}

class CustomRequest extends AggregateRoot<{ title: string }> {
  static create(title: string) {
    const request = new CustomRequest({ title });
    request.addDomainEvent(new RequestCreatedEvent(request));
    return request;
  }

  cancel() {
    this.addDomainEvent(new RequestCanceledEvent(this));
  }
}

// Repositório in-memory como os de `test/repositories/`: despacha os eventos
// do agregado só depois de persistir.
class InMemoryRequestsRepository {
  public items: CustomRequest[] = [];
  public failNextSave = false;

  async save(request: CustomRequest): Promise<void> {
    if (this.failNextSave) {
      this.failNextSave = false;
      throw new Error('falha ao salvar');
    }
    await Promise.resolve();
    this.items.push(request);
    DomainEvents.dispatchEventsForAggregate(request.id);
  }
}

describe('DomainEvents', () => {
  let repository: InMemoryRequestsRepository;

  beforeEach(() => {
    DomainEvents.clearHandlers();
    DomainEvents.clearMarkedAggregates();
    repository = new InMemoryRequestsRepository();
  });

  it('o agregado guarda o evento ao ser criado, sem despachar', () => {
    const handler = jest.fn();
    DomainEvents.register(handler, RequestCreatedEvent.name);

    const request = CustomRequest.create('Admissão');

    expect(request.domainEvents).toHaveLength(1);
    expect(request.domainEvents[0]).toBeInstanceOf(RequestCreatedEvent);
    expect(handler).not.toHaveBeenCalled();
  });

  it('agregado → save no repositório → handler chamado com o evento', async () => {
    const handler = jest.fn();
    DomainEvents.register(handler, RequestCreatedEvent.name);
    const request = CustomRequest.create('Admissão');

    await repository.save(request);

    expect(handler).toHaveBeenCalledTimes(1);
    const event = handler.mock.calls[0][0] as RequestCreatedEvent;
    expect(event).toBeInstanceOf(RequestCreatedEvent);
    expect(event.request).toBe(request);
    expect(request.domainEvents).toHaveLength(0);
  });

  it('não despacha quando o save falha', async () => {
    const handler = jest.fn();
    DomainEvents.register(handler, RequestCreatedEvent.name);
    const request = CustomRequest.create('Admissão');
    repository.failNextSave = true;

    await expect(repository.save(request)).rejects.toThrow('falha ao salvar');

    expect(handler).not.toHaveBeenCalled();
    expect(request.domainEvents).toHaveLength(1);
  });

  it('cada handler recebe só o evento em que se registrou', async () => {
    const onCreated = jest.fn();
    const onCanceled = jest.fn();
    DomainEvents.register(onCreated, RequestCreatedEvent.name);
    DomainEvents.register(onCanceled, RequestCanceledEvent.name);
    const request = CustomRequest.create('Admissão');
    await repository.save(request);

    request.cancel();
    await repository.save(request);

    expect(onCreated).toHaveBeenCalledTimes(1);
    expect(onCanceled).toHaveBeenCalledTimes(1);
  });

  it('vários handlers podem ouvir o mesmo evento', async () => {
    const first = jest.fn();
    const second = jest.fn();
    DomainEvents.register(first, RequestCreatedEvent.name);
    DomainEvents.register(second, RequestCreatedEvent.name);

    await repository.save(CustomRequest.create('Admissão'));

    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('salvar de novo sem eventos novos não despacha outra vez', async () => {
    const handler = jest.fn();
    DomainEvents.register(handler, RequestCreatedEvent.name);
    const request = CustomRequest.create('Admissão');

    await repository.save(request);
    await repository.save(request);

    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('só despacha os eventos do agregado salvo', async () => {
    const handler = jest.fn();
    DomainEvents.register(handler, RequestCreatedEvent.name);
    const saved = CustomRequest.create('Salva');
    const notSaved = CustomRequest.create('Não salva');

    await repository.save(saved);

    expect(handler).toHaveBeenCalledTimes(1);
    expect((handler.mock.calls[0][0] as RequestCreatedEvent).request).toBe(
      saved,
    );
    expect(notSaved.domainEvents).toHaveLength(1);
  });
});
