import type { NewOutboxMessage, Outbox } from '@nestjs/outbox';
import { AggregateRoot } from '../../../core/entities/aggregate-root';
import {
  AggregateTransaction,
  type PrismaTransaction,
} from './aggregate-transaction';
import type { PrismaService } from './prisma.service';

class Order extends AggregateRoot<Record<string, never>> {
  static create(): Order {
    return new Order({});
  }

  raise(name: string): void {
    this.addDomainEvent({ topic: `orders.${name}`, payload: { name } });
  }
}

// O e2e (prisma-companies-repository.e2e-spec.ts) cobre a transação de
// verdade. Aqui, Prisma e outbox são dublês, para controlar o momento em
// que cada coisa acontece.
describe('AggregateTransaction', () => {
  const tx = {} as PrismaTransaction;
  let written: NewOutboxMessage[];
  let add: jest.Mock<Promise<void>, [PrismaTransaction, NewOutboxMessage[]]>;
  let notify: jest.Mock;
  let transaction: AggregateTransaction;

  beforeEach(() => {
    written = [];
    add = jest.fn((_tx: PrismaTransaction, messages: NewOutboxMessage[]) => {
      written.push(...messages);
      return Promise.resolve();
    });
    notify = jest.fn();
    const prisma = {
      $transaction: (work: (tx: PrismaTransaction) => Promise<unknown>) =>
        work(tx),
    } as unknown as PrismaService;
    transaction = new AggregateTransaction(prisma, {
      add,
      notify,
    } as unknown as Outbox<PrismaTransaction>);
  });

  it('grava os eventos no outbox, com o id do agregado como key, e limpa o agregado', async () => {
    const order = Order.create();
    order.raise('placed');

    await transaction.run(order, () => Promise.resolve());

    expect(written).toEqual([
      {
        topic: 'orders.placed',
        payload: { name: 'placed' },
        key: order.id.toString(),
      },
    ]);
    expect(order.domainEvents).toEqual([]);
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('mantém no agregado o evento gerado durante o save, para o próximo save', async () => {
    const order = Order.create();
    order.raise('placed');
    // O evento chega depois da gravação no outbox, antes do commit.
    add.mockImplementationOnce((_tx, messages) => {
      written.push(...messages);
      order.raise('paid');
      return Promise.resolve();
    });

    await transaction.run(order, () => Promise.resolve());

    expect(written.map((message) => message.topic)).toEqual(['orders.placed']);
    expect(order.domainEvents.map((event) => event.topic)).toEqual([
      'orders.paid',
    ]);

    await transaction.run(order, () => Promise.resolve());

    expect(written.map((message) => message.topic)).toEqual([
      'orders.placed',
      'orders.paid',
    ]);
    expect(order.domainEvents).toEqual([]);
  });

  it('se a escrita falhar, não grava nada e os eventos continuam no agregado', async () => {
    const order = Order.create();
    order.raise('placed');

    await expect(
      transaction.run(order, () => Promise.reject(new Error('falhou'))),
    ).rejects.toThrow('falhou');

    expect(add).not.toHaveBeenCalled();
    expect(order.domainEvents).toHaveLength(1);
    expect(notify).not.toHaveBeenCalled();
  });

  it('sem eventos, não chama o outbox nem acorda o relay', async () => {
    await transaction.run(Order.create(), () => Promise.resolve());

    expect(add).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });
});
