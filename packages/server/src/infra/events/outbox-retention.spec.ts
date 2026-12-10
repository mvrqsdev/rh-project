import type { OutboxInbox } from '@nestjs/outbox';
import { INBOX_RETENTION, OutboxRetention } from './outbox-retention';

describe('OutboxRetention', () => {
  it('apaga do inbox os registros mais antigos que a retenção', async () => {
    const prune = jest.fn().mockResolvedValue(3);
    const retention = new OutboxRetention({ prune } as unknown as OutboxInbox);

    await retention.pruneInbox();

    expect(INBOX_RETENTION).toBe('30d');
    expect(prune).toHaveBeenCalledWith('30d');
  });
});
