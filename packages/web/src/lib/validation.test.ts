import { resetPasswordRequestSchema, signInRequestSchema } from '@rh/contracts';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import './validation';

function messages(schema: z.ZodType, value: unknown): Record<string, string> {
  const result = schema.safeParse(value);
  if (result.success) return {};
  return Object.fromEntries(
    result.error.issues.map((issue) => [issue.path.join('.'), issue.message]),
  );
}

describe('mensagens de validação', () => {
  it('traduz os schemas do @rh/contracts', () => {
    expect(messages(signInRequestSchema, { email: '', password: '' })).toEqual({
      email: 'Preencha este campo.',
      password: 'Preencha este campo.',
    });
    expect(
      messages(signInRequestSchema, { email: 'ana', password: 'x' }),
    ).toEqual({ email: 'Informe um e-mail válido.' });
    expect(
      messages(resetPasswordRequestSchema, { token: 't', password: 'curta' }),
    ).toEqual({ password: 'Use pelo menos 8 caracteres.' });
  });

  it('cobre limite máximo e campo ausente', () => {
    expect(
      messages(z.object({ name: z.string().max(3) }), { name: 'abcd' }),
    ).toEqual({ name: 'Use no máximo 3 caracteres.' });
    expect(
      messages(z.object({ ids: z.array(z.string()).max(1) }), {
        ids: ['a', 'b'],
      }),
    ).toEqual({ ids: 'Selecione no máximo 1.' });
    expect(messages(z.object({ name: z.string() }), {})).toEqual({
      name: 'Preencha este campo.',
    });
  });

  it('mantém a mensagem própria do schema', () => {
    expect(
      messages(resetPasswordRequestSchema, {
        token: 't',
        password: '😀'.repeat(1100),
      }),
    ).toEqual({ password: 'A senha é longa demais.' });
  });

  it('cai nas mensagens em português do zod no resto', () => {
    expect(messages(z.object({ n: z.number() }), { n: 'x' }).n).toMatch(
      /inválid/i,
    );
  });
});
