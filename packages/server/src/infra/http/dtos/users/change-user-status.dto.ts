import type { ChangeUserStatusRequest } from '@rh/contracts';
import { IsBoolean } from 'class-validator';

// Corpo do PATCH /users/:id/status (contrato `changeUserStatusRequestSchema`).
export class ChangeUserStatusDto implements ChangeUserStatusRequest {
  @IsBoolean()
  isActive: boolean;
}
