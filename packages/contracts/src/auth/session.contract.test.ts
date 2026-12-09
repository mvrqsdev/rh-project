import { describe, expect, it } from 'vitest';
import { sessionResponseSchema } from './session.contract.js';

const user = {
  id: '0b6a3f2e-9c1d-4e5f-8a7b-6c5d4e3f2a1b',
  name: 'Maria',
  email: 'maria@empresa.com.br',
  isAdmin: false,
};

describe('sessionResponseSchema', () => {
  it('aceita o usuário logado', () => {
    expect(sessionResponseSchema.safeParse({ user }).success).toBe(true);
  });

  it.each([
    ['id que não é UUID', { ...user, id: '1' }],
    ['sem isAdmin', { id: user.id, name: user.name, email: user.email }],
    ['e-mail inválido', { ...user, email: 'maria' }],
  ])('recusa %s', (_, body) => {
    expect(sessionResponseSchema.safeParse({ user: body }).success).toBe(false);
  });
});
