import {
  DOCUMENT_KEY_PATTERN,
  type DocumentTemplateDocumentRequest,
  type DocumentTemplateRequest,
  MAX_DOCUMENT_INSTRUCTION_LENGTH,
  MAX_DOCUMENT_KEY_LENGTH,
  MAX_DOCUMENT_LABEL_LENGTH,
  MAX_DOCUMENT_MAX_FILES,
  MAX_TEMPLATE_DOCUMENTS,
  MAX_TEMPLATE_NAME_LENGTH,
  MIN_DOCUMENT_MAX_FILES,
  UUID_PATTERN,
} from '@rh/contracts';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

// Um documento do corpo (contrato `documentTemplateDocumentRequestSchema`).
// `id` e `maxFiles` podem faltar, mas não ser `null` (o `@IsOptional`
// aceitaria `null`, e o contrato não aceita): por isso o `@ValidateIf`.
export class DocumentTemplateDocumentDto implements DocumentTemplateDocumentRequest {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Matches(UUID_PATTERN, { message: 'Documento inválido.' })
  id?: string;

  @IsString()
  @MaxLength(MAX_DOCUMENT_LABEL_LENGTH)
  @Matches(/\S/, { message: 'Informe o nome do documento.' })
  label: string;

  @IsString()
  @MinLength(1)
  @MaxLength(MAX_DOCUMENT_KEY_LENGTH)
  @Matches(DOCUMENT_KEY_PATTERN, {
    message: 'Use só letras minúsculas, números, "_" e "-".',
  })
  key: string;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_DOCUMENT_INSTRUCTION_LENGTH)
  instruction?: string | null;

  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(MIN_DOCUMENT_MAX_FILES)
  @Max(MAX_DOCUMENT_MAX_FILES)
  maxFiles?: number;
}

// Corpo do POST e do PUT dos templates, globais e da empresa (contrato
// `documentTemplateRequestSchema`). O agregado confere as mesmas regras.
export class DocumentTemplateDto implements DocumentTemplateRequest {
  @IsString()
  @MaxLength(MAX_TEMPLATE_NAME_LENGTH)
  @Matches(/\S/, { message: 'Informe o nome do template.' })
  name: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Inclua ao menos um documento.' })
  @ArrayMaxSize(MAX_TEMPLATE_DOCUMENTS)
  @ValidateNested({ each: true })
  @Type(() => DocumentTemplateDocumentDto)
  @ArrayUnique(
    (document: Partial<DocumentTemplateDocumentDto> | null) => document?.key,
    { message: 'A chave de um documento se repete no template.' },
  )
  documents: DocumentTemplateDocumentDto[];
}
