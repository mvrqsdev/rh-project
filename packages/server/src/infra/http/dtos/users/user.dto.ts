import {
  EMAIL_PATTERN,
  MAX_EMAIL_LENGTH,
  MAX_USER_COMPANIES,
  MAX_USER_NAME_LENGTH,
  UUID_PATTERN,
  type UserRequest,
} from '@rh/contracts';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

// Corpo do POST /users e do PUT /users/:id (contrato `userRequestSchema`).
// Se as empresas existem e estão ativas, quem confere é o domínio.
export class UserDto implements UserRequest {
  @IsString()
  @MaxLength(MAX_USER_NAME_LENGTH)
  @Matches(/\S/, { message: 'Informe o nome do usuário.' })
  name: string;

  @IsString()
  @MaxLength(MAX_EMAIL_LENGTH)
  @Matches(EMAIL_PATTERN, { message: 'Informe um e-mail válido.' })
  email: string;

  @IsBoolean()
  isAdmin: boolean;

  @IsArray()
  @ArrayMaxSize(MAX_USER_COMPANIES)
  @IsString({ each: true })
  @Matches(UUID_PATTERN, {
    each: true,
    message: 'Empresa inválida.',
  })
  companyIds: string[];
}
