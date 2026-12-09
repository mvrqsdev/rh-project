import {
  MAX_PASSWORD_LENGTH,
  MAX_RESET_TOKEN_LENGTH,
  MIN_PASSWORD_LENGTH,
  type ResetPasswordRequest,
} from '@rh/contracts';
import { IsString, MaxLength, MinLength } from 'class-validator';

// Corpo do POST /auth/reset-password (contrato `resetPasswordRequestSchema`).
export class ResetPasswordDto implements ResetPasswordRequest {
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_RESET_TOKEN_LENGTH)
  token: string;

  @IsString()
  @MinLength(MIN_PASSWORD_LENGTH)
  @MaxLength(MAX_PASSWORD_LENGTH)
  password: string;
}
