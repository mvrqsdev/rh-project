import {
  MAX_PASSWORD_LENGTH,
  MAX_RESET_TOKEN_LENGTH,
  MIN_PASSWORD_LENGTH,
  resetPasswordRequestSchema,
} from '@rh/contracts';
import { dtoParityMismatches } from '../../../../../test/contracts/dto-parity';
import { ResetPasswordDto } from './reset-password.dto';

const TOKEN = 'Xk3_-9aB'.repeat(5) + 'abc';
const PASSWORD = 'senha-nova-123';

describe('ResetPasswordDto', () => {
  it('concorda com o contrato resetPasswordRequestSchema', async () => {
    const mismatches = await dtoParityMismatches(
      resetPasswordRequestSchema,
      ResetPasswordDto,
      {
        valid: [
          { token: TOKEN, password: PASSWORD },
          { token: 'x', password: 'x'.repeat(MIN_PASSWORD_LENGTH) },
          {
            token: 'x'.repeat(MAX_RESET_TOKEN_LENGTH),
            password: 'x'.repeat(MAX_PASSWORD_LENGTH),
          },
          { token: TOKEN, password: PASSWORD, extra: true },
          // 2048 "ç" = 4096 bytes: o limite exato do hash.
          { token: TOKEN, password: 'ç'.repeat(2048) },
        ],
        invalid: [
          {},
          { token: TOKEN },
          { password: PASSWORD },
          { token: '', password: PASSWORD },
          { token: 'x'.repeat(MAX_RESET_TOKEN_LENGTH + 1), password: PASSWORD },
          { token: TOKEN, password: 'x'.repeat(MIN_PASSWORD_LENGTH - 1) },
          { token: TOKEN, password: 'x'.repeat(MAX_PASSWORD_LENGTH + 1) },
          { token: 42, password: PASSWORD },
          // 2100 caracteres, 4200 bytes.
          { token: TOKEN, password: 'ç'.repeat(2100) },
          { token: TOKEN, password: 12345678 },
        ],
      },
    );

    expect(mismatches).toEqual([]);
  });
});
