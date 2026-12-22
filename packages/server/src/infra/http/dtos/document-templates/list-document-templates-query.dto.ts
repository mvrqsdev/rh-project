import {
  type ListDocumentTemplatesQuery,
  MAX_TEMPLATE_NAME_LENGTH,
  MAX_TEMPLATES_PAGE,
  MAX_TEMPLATES_PER_PAGE,
} from '@rh/contracts';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

// Query das listagens de templates (contrato
// `listDocumentTemplatesQuerySchema`). Os números chegam como texto: o
// `@Type` converte, como o `z.coerce` do contrato.
export class ListDocumentTemplatesQueryDto implements ListDocumentTemplatesQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_TEMPLATES_PAGE)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_TEMPLATES_PER_PAGE)
  perPage?: number;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_TEMPLATE_NAME_LENGTH)
  name?: string;
}
