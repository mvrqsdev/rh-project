import {
  type ListCompaniesQuery,
  MAX_COMPANIES_PAGE,
  MAX_COMPANIES_PER_PAGE,
  MAX_COMPANY_NAME_LENGTH,
} from '@rh/contracts';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

// Query do GET /companies (contrato `listCompaniesQuerySchema`). Os números
// chegam como texto: o `@Type` converte, como o `z.coerce` do contrato.
export class ListCompaniesQueryDto implements ListCompaniesQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_COMPANIES_PAGE)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_COMPANIES_PER_PAGE)
  perPage?: number;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_COMPANY_NAME_LENGTH)
  name?: string;

  @IsOptional()
  @IsIn(['active', 'inactive'])
  status?: 'active' | 'inactive';
}
