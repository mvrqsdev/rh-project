import { forgotPasswordRequestSchema } from '@rh/contracts';
import { dtoParityMismatches } from '../../../../../test/contracts/dto-parity';
import { ForgotPasswordDto } from './forgot-password.dto';

describe('ForgotPasswordDto', () => {
  it('concorda com o contrato forgotPasswordRequestSchema', async () => {
    const mismatches = await dtoParityMismatches(
      forgotPasswordRequestSchema,
      ForgotPasswordDto,
      {
        valid: [
          { email: 'maria@empresa.com.br' },
          { email: 'maria.silva+rh@sub.empresa.com.br', extra: 1 },
        ],
        invalid: [
          {},
          { email: '' },
          { email: 'maria' },
          { email: 'maria@empresa' },
          { email: 42 },
          { email: 'joão@empresa.com.br' },
          { email: 'maria!rh@empresa.com' },
          { email: '"a b"@empresa.com' },
        ],
      },
    );

    expect(mismatches).toEqual([]);
  });
});
