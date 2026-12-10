import { describe, expect, it } from 'vitest';
import {
  MAX_PASSWORD_LENGTH,
  signInRequestSchema,
} from './sign-in.contract.js';

describe('signInRequestSchema', () => {
  it('aceita e-mail e senha', () => {
    expect(
      signInRequestSchema.safeParse({
        email: 'maria@empresa.com.br',
        password: 'qualquer-senha',
      }).success,
    ).toBe(true);
  });

  it.each([
    ['e-mail inválido', { email: 'maria', password: 'x' }],
    ['e-mail com acento', { email: 'joão@empresa.com.br', password: 'x' }],
    ['senha vazia', { email: 'maria@empresa.com.br', password: '' }],
    [
      'senha acima do limite do hash',
      {
        email: 'maria@empresa.com.br',
        password: 'x'.repeat(MAX_PASSWORD_LENGTH + 1),
      },
    ],
    ['sem senha', { email: 'maria@empresa.com.br' }],
  ])('recusa %s', (_, body) => {
    expect(signInRequestSchema.safeParse(body).success).toBe(false);
  });
});
