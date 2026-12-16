import { type SwitchActiveCompanyRequest, UUID_PATTERN } from '@rh/contracts';
import { IsString, Matches } from 'class-validator';

// Corpo do PUT /me/active-company (contrato `switchActiveCompanyRequestSchema`).
export class SwitchActiveCompanyDto implements SwitchActiveCompanyRequest {
  @IsString()
  @Matches(UUID_PATTERN, { message: 'Empresa inválida.' })
  companyId: string;
}
