import {
  type CompanyRequest,
  MAX_CNPJ_LENGTH,
  MAX_COMPANY_NAME_LENGTH,
} from '@rh/contracts';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

// Corpo do POST /companies e do PUT /companies/:id (contrato
// `companyRequestSchema`). Os dígitos do CNPJ são conferidos no domínio.
export class CompanyDto implements CompanyRequest {
  @IsString()
  @MaxLength(MAX_COMPANY_NAME_LENGTH)
  @Matches(/\S/, { message: 'Informe o nome da empresa.' })
  name: string;

  @IsString()
  @MinLength(1)
  @MaxLength(MAX_CNPJ_LENGTH)
  cnpj: string;
}
