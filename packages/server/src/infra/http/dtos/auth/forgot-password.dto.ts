import { EMAIL_PATTERN, type ForgotPasswordRequest } from '@rh/contracts';
import { IsString, Matches } from 'class-validator';

// Corpo do POST /auth/forgot-password (contrato `forgotPasswordRequestSchema`).
export class ForgotPasswordDto implements ForgotPasswordRequest {
  @IsString()
  @Matches(EMAIL_PATTERN, { message: 'Informe um e-mail válido.' })
  email: string;
}
