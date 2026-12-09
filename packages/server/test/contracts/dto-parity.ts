// O `@Type` do class-transformer lê os metadados de tipo: o Nest carrega o
// `reflect-metadata` no app, e o teste unitário precisa carregar aqui.
import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { ZodType } from 'zod';

export interface DtoParityCases {
  /** Entradas que o schema e o DTO devem aceitar. */
  valid: unknown[];
  /** Entradas que o schema e o DTO devem recusar. */
  invalid: unknown[];
}

export interface DtoParityMismatch {
  input: unknown;
  expected: 'aceita' | 'recusa';
  zod: 'aceita' | 'recusa';
  dto: 'aceita' | 'recusa';
  /** As restrições do class-validator que falharam, quando o DTO recusou. */
  dtoErrors: string[];
}

/**
 * Passa os mesmos casos no schema Zod do contrato (o que o web valida) e no
 * DTO class-validator do server, e devolve os casos em que algum dos dois
 * não deu a resposta esperada. Uma lista vazia é paridade.
 *
 *   it('o DTO concorda com o contrato', async () => {
 *     expect(
 *       await dtoParityMismatches(signInRequestSchema, SignInDto, {
 *         valid: [{ email: 'maria@empresa.com.br', password: 'x' }],
 *         invalid: [{ email: 'maria', password: 'x' }],
 *       }),
 *     ).toEqual([]);
 *   });
 *
 * O DTO é validado com `plainToInstance` e `validate({ whitelist: true })`:
 * campos fora do DTO são descartados, como o Zod faz por padrão. O
 * `ValidationPipe` global (`src/infra/configure-app.ts`) usa as mesmas
 * opções (`whitelist: true`, sem `forbidNonWhitelisted`), para o server
 * aceitar o mesmo que o web.
 */
export async function dtoParityMismatches<T extends object>(
  schema: ZodType,
  Dto: new () => T,
  cases: DtoParityCases,
): Promise<DtoParityMismatch[]> {
  const all = [
    ...cases.valid.map((input) => ({ input, expected: 'aceita' as const })),
    ...cases.invalid.map((input) => ({ input, expected: 'recusa' as const })),
  ];

  const mismatches: DtoParityMismatch[] = [];
  for (const { input, expected } of all) {
    const zod = schema.safeParse(input).success ? 'aceita' : 'recusa';
    const errors = await validate(plainToInstance(Dto, input), {
      whitelist: true,
    });
    const dto = errors.length === 0 ? 'aceita' : 'recusa';

    if (zod !== expected || dto !== expected) {
      mismatches.push({
        input,
        expected,
        zod,
        dto,
        dtoErrors: errors.flatMap((error) =>
          Object.keys(error.constraints ?? {}),
        ),
      });
    }
  }

  return mismatches;
}
