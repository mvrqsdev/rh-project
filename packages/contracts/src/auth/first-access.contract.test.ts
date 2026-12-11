import { describe, expect, it } from 'vitest';
import {
  firstAccessRequestSchema,
  MAX_FIRST_ACCESS_TOKEN_LENGTH,
} from './first-access.contract.js';

describe('firstAccessRequestSchema', () => {
  it('aceita token e senha de 8 caracteres', () => {
    expect(
      firstAccessRequestSchema.safeParse({ token: 'abc', password: '12345678' })
        .success,
    ).toBe(true);
  });

  it.each([
    ['senha curta', { token: 'abc', password: '1234567' }],
    [
      'senha que não cabe no hash',
      { token: 'abc', password: 'ç'.repeat(2100) },
    ],
    ['sem token', { token: '', password: '12345678' }],
    [
      'token longo demais',
      {
        token: 'x'.repeat(MAX_FIRST_ACCESS_TOKEN_LENGTH + 1),
        password: '12345678',
      },
    ],
  ])('recusa %s', (_, body) => {
    expect(firstAccessRequestSchema.safeParse(body).success).toBe(false);
  });
});
