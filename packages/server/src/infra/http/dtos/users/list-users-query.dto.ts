import {
  type ListUsersQuery,
  MAX_USER_NAME_LENGTH,
  MAX_USERS_PAGE,
  MAX_USERS_PER_PAGE,
  USER_STATUSES,
  UUID_PATTERN,
} from '@rh/contracts';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

// Query do GET /users (contrato `listUsersQuerySchema`). Os números chegam
// como texto: o `@Type` converte, como o `z.coerce` do contrato.
export class ListUsersQueryDto implements ListUsersQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_USERS_PAGE)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_USERS_PER_PAGE)
  perPage?: number;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_USER_NAME_LENGTH)
  search?: string;

  @IsOptional()
  @IsIn(USER_STATUSES)
  status?: 'pending' | 'active' | 'inactive';

  @IsOptional()
  @IsString()
  @Matches(UUID_PATTERN, { message: 'Empresa inválida.' })
  companyId?: string;
}
