import {
  EMAIL_PATTERN,
  MAX_PASSWORD_LENGTH,
  type SignInRequest,
} from '@rh/contracts';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

// Corpo do POST /auth/login. `implements` amarra o DTO ao contrato: se um
// campo mudar no `@rh/contracts`, o server para de compilar. As regras finas
// (formato, tamanho) ficam escritas aqui e no schema Zod, e o teste de
// paridade (`sign-in.dto.spec.ts`) confere que os dois concordam.
export class SignInDto implements SignInRequest {
  @IsString()
  @Matches(EMAIL_PATTERN, { message: 'Informe um e-mail válido.' })
  email: string;

  @IsString()
  @MinLength(1)
  @MaxLength(MAX_PASSWORD_LENGTH)
  password: string;
}
