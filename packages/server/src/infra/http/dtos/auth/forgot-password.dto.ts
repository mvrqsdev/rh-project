import type { ForgotPasswordRequest } from '@rh/contracts';
import { IsEmail } from 'class-validator';

// Corpo do POST /auth/forgot-password (contrato `forgotPasswordRequestSchema`).
export class ForgotPasswordDto implements ForgotPasswordRequest {
  @IsEmail()
  email: string;
}
