import { outboxOptions } from './outbox-options';

describe('outboxOptions', () => {
  it('liga ou desliga o relay conforme OUTBOX_RELAY', () => {
    expect(outboxOptions({ OUTBOX_RELAY: 'on' }).relay?.enabled).toBe(true);
    expect(outboxOptions({ OUTBOX_RELAY: 'off' }).relay?.enabled).toBe(false);
  });

  it('deixa folga entre o tempo de uma entrega e o lease', () => {
    // O relay não começa uma entrega com menos de `publishTimeout` de lease.
    expect(outboxOptions({ OUTBOX_RELAY: 'on' }).relay).toMatchObject({
      lease: '1m',
      publishTimeout: '30s',
    });
  });
});
