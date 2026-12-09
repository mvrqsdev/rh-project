import { MAX_PASSWORD_LENGTH, signInRequestSchema } from '@rh/contracts';
import { dtoParityMismatches } from '../../../../../test/contracts/dto-parity';
import { SignInDto } from './sign-in.dto';

const EMAIL = 'maria@empresa.com.br';

describe('SignInDto', () => {
  it('concorda com o contrato signInRequestSchema', async () => {
    const mismatches = await dtoParityMismatches(
      signInRequestSchema,
      SignInDto,
      {
        valid: [
          { email: EMAIL, password: 'x' },
          { email: 'maria.silva+rh@sub.empresa.com.br', password: 'senha' },
          { email: EMAIL, password: 'x'.repeat(MAX_PASSWORD_LENGTH) },
          // Campo extra: os dois descartam e aceitam o resto.
          { email: EMAIL, password: 'x', lembrar: true },
        ],
        invalid: [
          {},
          { email: EMAIL },
          { password: 'x' },
          { email: 'maria', password: 'x' },
          { email: 'maria@empresa', password: 'x' },
          { email: 'maria @empresa.com.br', password: 'x' },
          { email: EMAIL, password: '' },
          { email: EMAIL, password: 'x'.repeat(MAX_PASSWORD_LENGTH + 1) },
          { email: EMAIL, password: 123 },
          { email: 42, password: 'x' },
          // O @IsEmail() do class-validator aceitava estes; o Zod recusa.
          { email: 'joão@empresa.com.br', password: 'x' },
          { email: 'maria!rh@empresa.com', password: 'x' },
          { email: '"a b"@empresa.com', password: 'x' },
        ],
      },
    );

    expect(mismatches).toEqual([]);
  });

  it('o helper acusa quando o DTO diverge do contrato', async () => {
    // Um contrato mais rígido que o DTO (recusa campos extras): o helper
    // aponta o caso em que os dois discordam.
    const zodOnly = await dtoParityMismatches(
      signInRequestSchema.extend({}).strict(),
      SignInDto,
      { valid: [{ email: EMAIL, password: 'x', extra: 1 }], invalid: [] },
    );
    expect(zodOnly).toEqual([
      expect.objectContaining({
        expected: 'aceita',
        zod: 'recusa',
        dto: 'aceita',
      }),
    ]);
  });
});
