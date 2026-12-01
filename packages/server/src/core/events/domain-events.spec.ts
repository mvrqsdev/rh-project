import { AggregateRoot } from '../entities/aggregate-root';
import { UniqueEntityID } from '../entities/unique-entity-id';
import type { DomainEvent } from './domain-event';
import { DomainEvents } from './domain-events';

class RequestCreatedEvent implements DomainEvent {
  public occurredAt = new Date();

  constructor(public readonly request: CustomRequest) {}

  getAggregateId(): UniqueEntityID {
    return this.request.id;
  }
}

class RequestCanceledEvent implements DomainEvent {
  public occurredAt = new Date();

  constructor(public readonly request: CustomRequest) {}

  getAggregateId(): UniqueEntityID {
    return this.request.id;
  }
}

class CustomRequest extends AggregateRoot<{ title: string }> {
  static create(title: string, id?: UniqueEntityID) {
    const request = new CustomRequest({ title }, id);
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
    DomainEvents.dispatchEventsForAggregate(request);
  }
}

describe('DomainEvents', () => {
  let repository: InMemoryRequestsRepository;
  let onHandlerError: jest.Mock;

  beforeEach(() => {
    DomainEvents.clearHandlers();
    onHandlerError = jest.fn();
    DomainEvents.onHandlerError = onHandlerError;
    repository = new InMemoryRequestsRepository();
  });

  it('o agregado guarda o evento ao ser criado, sem despachar', () => {
    const handler = jest.fn();
    DomainEvents.register(RequestCreatedEvent, handler);

    const request = CustomRequest.create('Admissão');

    expect(request.domainEvents).toHaveLength(1);
    expect(request.domainEvents[0]).toBeInstanceOf(RequestCreatedEvent);
    expect(handler).not.toHaveBeenCalled();
  });

  it('agregado → save no repositório → handler chamado com o evento', async () => {
    const handler = jest.fn();
    DomainEvents.register(RequestCreatedEvent, handler);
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
    DomainEvents.register(RequestCreatedEvent, handler);
    const request = CustomRequest.create('Admissão');
    repository.failNextSave = true;

    await expect(repository.save(request)).rejects.toThrow('falha ao salvar');

    expect(handler).not.toHaveBeenCalled();
    expect(request.domainEvents).toHaveLength(1);
  });

  it('cada handler recebe só o evento em que se registrou', async () => {
    const onCreated = jest.fn();
    const onCanceled = jest.fn();
    DomainEvents.register(RequestCreatedEvent, onCreated);
    DomainEvents.register(RequestCanceledEvent, onCanceled);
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
    DomainEvents.register(RequestCreatedEvent, first);
    DomainEvents.register(RequestCreatedEvent, second);

    await repository.save(CustomRequest.create('Admissão'));

    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('salvar de novo sem eventos novos não despacha outra vez', async () => {
    const handler = jest.fn();
    DomainEvents.register(RequestCreatedEvent, handler);
    const request = CustomRequest.create('Admissão');

    await repository.save(request);
    await repository.save(request);

    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('despacha os eventos da instância salva, mesmo com outra instância do mesmo id', async () => {
    const handler = jest.fn();
    DomainEvents.register(RequestCanceledEvent, handler);
    const id = new UniqueEntityID('req-1');
    const stale = CustomRequest.create('Admissão', id);
    stale.cancel(); // nunca é salva
    const loaded = CustomRequest.create('Admissão', id);
    loaded.clearEvents();
    loaded.cancel();

    await repository.save(loaded);

    expect(handler).toHaveBeenCalledTimes(1);
    expect((handler.mock.calls[0][0] as RequestCanceledEvent).request).toBe(
      loaded,
    );
  });

  it('eventos de classes diferentes com o mesmo nome não se misturam', async () => {
    const OtherCreatedEvent = (() => {
      // Mesmo nome de classe, outro contexto.
      class RequestCreatedEvent implements DomainEvent {
        public occurredAt = new Date();
        getAggregateId() {
          return new UniqueEntityID();
        }
      }
      return RequestCreatedEvent;
    })();
    const handler = jest.fn();
    DomainEvents.register(OtherCreatedEvent, handler);

    await repository.save(CustomRequest.create('Admissão'));

    expect(handler).not.toHaveBeenCalled();
  });

  describe('erros nos handlers', () => {
    it('um handler que lança não impede os outros nem derruba o save', async () => {
      const failing = jest.fn(() => {
        throw new Error('handler quebrou');
      });
      const next = jest.fn();
      DomainEvents.register(RequestCreatedEvent, failing);
      DomainEvents.register(RequestCreatedEvent, next);
      const request = CustomRequest.create('Admissão');

      await expect(repository.save(request)).resolves.toBeUndefined();

      expect(next).toHaveBeenCalledTimes(1);
      expect(request.domainEvents).toHaveLength(0);
      expect(onHandlerError).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'handler quebrou' }),
        expect.any(RequestCreatedEvent),
      );
    });

    it('um handler assíncrono que rejeita é capturado', async () => {
      DomainEvents.register(RequestCreatedEvent, () =>
        Promise.reject(new Error('fila fora do ar')),
      );

      await repository.save(CustomRequest.create('Admissão'));
      await new Promise((resolve) => setImmediate(resolve));

      expect(onHandlerError).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'fila fora do ar' }),
        expect.any(RequestCreatedEvent),
      );
    });
  });

  it('evento gerado por um handler durante o despacho espera o próximo save', async () => {
    const onCanceled = jest.fn();
    DomainEvents.register(RequestCreatedEvent, (event) =>
      event.request.cancel(),
    );
    DomainEvents.register(RequestCanceledEvent, onCanceled);
    const request = CustomRequest.create('Admissão');

    await repository.save(request);

    expect(onCanceled).not.toHaveBeenCalled();
    expect(request.domainEvents).toHaveLength(1);

    await repository.save(request);

    expect(onCanceled).toHaveBeenCalledTimes(1);
  });
});
