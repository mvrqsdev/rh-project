import {
  fitsPasswordHash,
  MAX_PASSWORD_LENGTH,
  MAX_RESET_TOKEN_LENGTH,
  MIN_PASSWORD_LENGTH,
  type ResetPasswordRequest,
} from '@rh/contracts';
import { IsString, MaxLength, MinLength, ValidateBy } from 'class-validator';

// Corpo do POST /auth/reset-password (contrato `resetPasswordRequestSchema`).
export class ResetPasswordDto implements ResetPasswordRequest {
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_RESET_TOKEN_LENGTH)
  token: string;

  @IsString()
  @MinLength(MIN_PASSWORD_LENGTH)
  @MaxLength(MAX_PASSWORD_LENGTH)
  // O limite do hash é em bytes: 2100 "ç" passam no MaxLength e não cabem.
  @ValidateBy({
    name: 'fitsPasswordHash',
    validator: {
      validate: (value) => typeof value === 'string' && fitsPasswordHash(value),
      defaultMessage: () => 'A senha é longa demais.',
    },
  })
  password: string;
}
