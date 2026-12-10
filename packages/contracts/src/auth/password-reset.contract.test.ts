import { describe, expect, it } from 'vitest';
import {
  forgotPasswordRequestSchema,
  MAX_RESET_TOKEN_LENGTH,
  MIN_PASSWORD_LENGTH,
  resetPasswordRequestSchema,
} from './password-reset.contract.js';
import { MAX_PASSWORD_LENGTH } from './sign-in.contract.js';

describe('forgotPasswordRequestSchema', () => {
  it('aceita um e-mail', () => {
    expect(
      forgotPasswordRequestSchema.safeParse({ email: 'maria@empresa.com.br' })
        .success,
    ).toBe(true);
  });

  it.each([[{}], [{ email: 'maria' }], [{ email: 42 }]])(
    'recusa %j',
    (body) => {
      expect(forgotPasswordRequestSchema.safeParse(body).success).toBe(false);
    },
  );
});

describe('resetPasswordRequestSchema', () => {
  const token = 'a'.repeat(43);

  it.each([
    ['a senha mínima', 'x'.repeat(MIN_PASSWORD_LENGTH)],
    ['a senha máxima', 'x'.repeat(MAX_PASSWORD_LENGTH)],
  ])('aceita %s', (_, password) => {
    expect(
      resetPasswordRequestSchema.safeParse({ token, password }).success,
    ).toBe(true);
  });

  it.each([
    ['senha curta', { token, password: 'x'.repeat(MIN_PASSWORD_LENGTH - 1) }],
    [
      'senha acima do limite do hash',
      { token, password: 'x'.repeat(MAX_PASSWORD_LENGTH + 1) },
    ],
    // 2100 caracteres, mas 4200 bytes em UTF-8.
    ['senha acima do limite em bytes', { token, password: 'ç'.repeat(2100) }],
    ['token vazio', { token: '', password: 'senha-nova-123' }],
    [
      'token longo demais',
      {
        token: 'a'.repeat(MAX_RESET_TOKEN_LENGTH + 1),
        password: 'senha-nova-123',
      },
    ],
    ['sem token', { password: 'senha-nova-123' }],
  ])('recusa %s', (_, body) => {
    expect(resetPasswordRequestSchema.safeParse(body).success).toBe(false);
  });
});
