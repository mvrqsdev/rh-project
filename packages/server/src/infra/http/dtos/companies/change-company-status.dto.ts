import type { ChangeCompanyStatusRequest } from '@rh/contracts';
import { IsBoolean } from 'class-validator';

// Corpo do PATCH /companies/:id/status (contrato `changeCompanyStatusRequestSchema`).
export class ChangeCompanyStatusDto implements ChangeCompanyStatusRequest {
  @IsBoolean()
  isActive: boolean;
}
