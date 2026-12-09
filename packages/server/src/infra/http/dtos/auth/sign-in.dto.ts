import { MAX_PASSWORD_LENGTH, type SignInRequest } from '@rh/contracts';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

// Corpo do POST /auth/login. `implements` amarra o DTO ao contrato: se um
// campo mudar no `@rh/contracts`, o server para de compilar. As regras finas
// (formato, tamanho) ficam escritas aqui e no schema Zod, e o teste de
// paridade (`sign-in.dto.spec.ts`) confere que os dois concordam.
export class SignInDto implements SignInRequest {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(1)
  @MaxLength(MAX_PASSWORD_LENGTH)
  password: string;
}
