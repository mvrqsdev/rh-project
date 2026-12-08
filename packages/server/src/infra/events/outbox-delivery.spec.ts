import type { OutboxHandlerContext } from '@nestjs/outbox';
import type { DomainEvent } from '../../core/events/domain-event';
import {
  currentOutboxDelivery,
  deliverToHandler,
  type OutboxDelivery,
} from './outbox-delivery';

type TestEvent = DomainEvent<'tests.something-happened', { id: string }>;

function makeContext(): OutboxHandlerContext {
  return {
    message: { id: 'msg-1', topic: 'tests.something-happened' },
    consumer: 'tests.consumer',
    attempt: 1,
    signal: new AbortController().signal,
  } as unknown as OutboxHandlerContext;
}

describe('deliverToHandler', () => {
  it('entrega o evento ({ topic, payload }) ao handler', async () => {
    const received: TestEvent[] = [];

    await deliverToHandler<TestEvent>(
      {
        handle: (event) => {
          received.push(event);
          return Promise.resolve();
        },
      },
      { id: '42' },
      makeContext(),
    );

    expect(received).toEqual([
      { topic: 'tests.something-happened', payload: { id: '42' } },
    ]);
  });

  it('expõe a entrega em andamento durante o handler, inclusive depois de um await', async () => {
    const context = makeContext();
    let seen: OutboxDelivery | undefined;

    await deliverToHandler<TestEvent>(
      {
        handle: async () => {
          await new Promise((resolve) => setTimeout(resolve, 1));
          seen = currentOutboxDelivery();
        },
      },
      { id: '42' },
      context,
    );

    expect(seen).toEqual({
      messageId: 'msg-1',
      consumer: 'tests.consumer',
      signal: context.signal,
    });
  });

  it('não há entrega fora de um consumidor', () => {
    expect(currentOutboxDelivery()).toBeUndefined();
  });

  it('repassa o erro do handler ao relay', async () => {
    const error = new Error('falhou');

    await expect(
      deliverToHandler<TestEvent>(
        { handle: () => Promise.reject(error) },
        { id: '42' },
        makeContext(),
      ),
    ).rejects.toBe(error);
  });
});
