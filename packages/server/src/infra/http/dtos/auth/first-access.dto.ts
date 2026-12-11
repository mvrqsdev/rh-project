import {
  type FirstAccessRequest,
  fitsPasswordHash,
  MAX_FIRST_ACCESS_TOKEN_LENGTH,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
} from '@rh/contracts';
import { IsString, MaxLength, MinLength, ValidateBy } from 'class-validator';

// Corpo do POST /auth/first-access (contrato `firstAccessRequestSchema`).
export class FirstAccessDto implements FirstAccessRequest {
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_FIRST_ACCESS_TOKEN_LENGTH)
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
