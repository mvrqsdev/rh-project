import { InMemoryOutbox } from '../../../test/events/in-memory-outbox';
import { AggregateRoot } from '../entities/aggregate-root';
import { UniqueEntityID } from '../entities/unique-entity-id';
import type { DomainEvent } from './domain-event';
import type { EventHandler } from './event-handler';

const REQUEST_CREATED = 'requests.request-created';
type RequestCreatedEvent = DomainEvent<
  typeof REQUEST_CREATED,
  { requestId: string; title: string; createdAt: string }
>;

const REQUEST_CANCELED = 'requests.request-canceled';
type RequestCanceledEvent = DomainEvent<
  typeof REQUEST_CANCELED,
  { requestId: string; reason: string | null }
>;

class CustomRequest extends AggregateRoot<{ title: string; tags: string[] }> {
  static create(title: string, id?: UniqueEntityID) {
    const request = new CustomRequest({ title, tags: [] }, id);
    request.addDomainEvent({
      topic: REQUEST_CREATED,
      payload: {
        requestId: request.id.toString(),
        title,
        createdAt: new Date('2026-12-01T12:00:00Z').toISOString(),
      },
    } satisfies RequestCreatedEvent);
    return request;
  }

  cancel(reason: string | null = null) {
    this.addDomainEvent({
      topic: REQUEST_CANCELED,
      payload: { requestId: this.id.toString(), reason },
    } satisfies RequestCanceledEvent);
  }
}

// Repositório in-memory como os de `test/repositories/`: grava o agregado e os
// eventos dele no outbox (o real faz isso na mesma transação) e só depois
// limpa os eventos do agregado.
class InMemoryRequestsRepository {
  public items: CustomRequest[] = [];
  public failNextSave = false;

  constructor(private readonly outbox: InMemoryOutbox) {}

  async save(request: CustomRequest): Promise<void> {
    if (this.failNextSave) {
      this.failNextSave = false;
      throw new Error('falha ao salvar');
    }
    await Promise.resolve();
    this.items.push(request);
    this.outbox.add(request);
    request.clearEvents();
  }
}

// Handler de exemplo, como ficaria no `application` do contexto.
class NotifyRequestCreated implements EventHandler<RequestCreatedEvent> {
  public notified: string[] = [];

  async handle(event: RequestCreatedEvent): Promise<void> {
    await Promise.resolve();
    this.notified.push(event.payload.requestId);
  }
}

describe('eventos de domínio (agregado → outbox → handler)', () => {
  let outbox: InMemoryOutbox;
  let repository: InMemoryRequestsRepository;

  beforeEach(() => {
    outbox = new InMemoryOutbox();
    repository = new InMemoryRequestsRepository(outbox);
  });

  it('o agregado guarda o evento ao ser criado, sem gravar no outbox', () => {
    const request = CustomRequest.create('Admissão');

    expect(request.domainEvents).toEqual([
      expect.objectContaining({ topic: REQUEST_CREATED }),
    ]);
    expect(outbox.messages).toEqual([]);
  });

  it('save grava o evento no outbox com tópico, payload e o id do agregado como key', async () => {
    const request = CustomRequest.create('Admissão');

    await repository.save(request);

    expect(outbox.messages).toEqual([
      {
        topic: REQUEST_CREATED,
        payload: {
          requestId: request.id.toString(),
          title: 'Admissão',
          createdAt: '2026-12-01T12:00:00.000Z',
        },
        key: request.id.toString(),
      },
    ]);
    expect(request.domainEvents).toHaveLength(0);
  });

  it('agregado → save → evento gravado → handler executado', async () => {
    const handler = new NotifyRequestCreated();
    const request = CustomRequest.create('Admissão');

    await repository.save(request);
    await outbox.deliver<RequestCreatedEvent>(REQUEST_CREATED, handler);

    expect(handler.notified).toEqual([request.id.toString()]);
  });

  it('quando o save falha, nada vai para o outbox e os eventos continuam no agregado', async () => {
    const request = CustomRequest.create('Admissão');
    repository.failNextSave = true;

    await expect(repository.save(request)).rejects.toThrow('falha ao salvar');

    expect(outbox.messages).toEqual([]);
    expect(request.domainEvents).toHaveLength(1);
  });

  it('salvar de novo sem eventos novos não grava outra vez', async () => {
    const request = CustomRequest.create('Admissão');

    await repository.save(request);
    await repository.save(request);

    expect(outbox.messages).toHaveLength(1);
  });

  it('grava os eventos de cada save na ordem em que aconteceram', async () => {
    const request = CustomRequest.create('Admissão');
    await repository.save(request);

    request.cancel('duplicada');
    await repository.save(request);

    expect(outbox.messages.map((message) => message.topic)).toEqual([
      REQUEST_CREATED,
      REQUEST_CANCELED,
    ]);
    expect(outbox.ofTopic(REQUEST_CANCELED)[0].payload).toEqual({
      requestId: request.id.toString(),
      reason: 'duplicada',
    });
  });

  it('deliver executa o handler só para as mensagens do tópico dele', async () => {
    const handler = new NotifyRequestCreated();
    const first = CustomRequest.create('Admissão');
    const second = CustomRequest.create('Desligamento');
    await repository.save(first);
    first.cancel();
    await repository.save(first);
    await repository.save(second);

    await outbox.deliver<RequestCreatedEvent>(REQUEST_CREATED, handler);

    expect(handler.notified).toEqual([
      first.id.toString(),
      second.id.toString(),
    ]);
  });

  it('o payload gravado é uma cópia: mudar o objeto depois do save não altera a mensagem', () => {
    class TaggedRequest extends AggregateRoot<object> {
      static create(tags: string[]) {
        const request = new TaggedRequest({}, new UniqueEntityID('req-1'));
        request.addDomainEvent({ topic: 'x.tagged', payload: { tags } });
        return request;
      }
    }
    const tags = ['urgente'];
    const request = TaggedRequest.create(tags);
    outbox.add(request);

    tags.push('alterada');

    expect(outbox.messages[0].payload).toEqual({ tags: ['urgente'] });
  });

  it('o tipo do payload recusa valores que não são JSON', () => {
    const event: DomainEvent<'x.created', { at: string }> = {
      topic: 'x.created',
      payload: { at: new Date().toISOString() },
    };

    const invalid: DomainEvent = {
      topic: 'x.created',
      // @ts-expect-error Date não é serializável; use toISOString().
      payload: { at: new Date() },
    };

    expect(event.topic).toBe(invalid.topic);
  });
});
