import type { DomainEvent } from '../events/domain-event';
import { AggregateRoot } from './aggregate-root';

class Order extends AggregateRoot<{ total: number }> {
  static create(): Order {
    return new Order({ total: 0 });
  }

  raise(name: string): DomainEvent {
    const event = { topic: `orders.${name}`, payload: {} };
    this.addDomainEvent(event);
    return event;
  }
}

describe('AggregateRoot', () => {
  it('guarda os eventos na ordem em que foram gerados', () => {
    const order = Order.create();

    const placed = order.raise('placed');
    const paid = order.raise('paid');

    expect(order.domainEvents).toEqual([placed, paid]);
  });

  it('clearEvents() sem argumento remove todos os eventos', () => {
    const order = Order.create();
    order.raise('placed');
    order.raise('paid');

    order.clearEvents();

    expect(order.domainEvents).toEqual([]);
  });

  it('clearEvents(gravados) mantém os eventos gerados depois da gravação', () => {
    const order = Order.create();
    const placed = order.raise('placed');
    const saved = [...order.domainEvents];

    // Gerado enquanto o save estava em andamento: não foi gravado.
    const paid = order.raise('paid');
    order.clearEvents(saved);

    expect(order.domainEvents).toEqual([paid]);
    expect(order.domainEvents).not.toContain(placed);
  });

  it('clearEvents(gravados) compara pela instância, não pelo conteúdo', () => {
    const order = Order.create();
    const first = order.raise('placed');
    const second = order.raise('placed');

    order.clearEvents([first]);

    expect(order.domainEvents).toEqual([second]);
    expect(order.domainEvents[0]).toBe(second);
  });
});
