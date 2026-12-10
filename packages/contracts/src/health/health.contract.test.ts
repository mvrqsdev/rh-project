import { describe, expect, it } from 'vitest';
import { healthResponseSchema } from './health.contract.js';

describe('healthResponseSchema', () => {
  it('aceita a resposta do /health', () => {
    expect(
      healthResponseSchema.parse({
        success: true,
        date: '2026-12-09T15:00:00.000Z',
      }),
    ).toEqual({ success: true, date: '2026-12-09T15:00:00.000Z' });
  });

  it.each([
    { success: false, date: '2026-12-09T15:00:00.000Z' },
    { success: true, date: 'ontem' },
    { success: true },
  ])('recusa %o', (body) => {
    expect(healthResponseSchema.safeParse(body).success).toBe(false);
  });
});
