import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { User } from '../../domain/users/enterprise/entities/user';

// Roda depois do guard global do `@nestjs/authentication`, que já pôs o
// usuário em `request.user`: sem sessão, a rota nem chega aqui (401).
@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{ user?: User | null }>();

    if (!request.user) {
      // Só acontece numa rota `@Public()` com `@AdminOnly()`: erro de uso.
      throw new UnauthorizedException();
    }
    if (!request.user.isAdmin) {
      throw new ForbiddenException('Apenas administradores.');
    }

    return true;
  }
}

/** Rota (ou controller) só para administradores: 403 para os demais. */
export const AdminOnly = (): MethodDecorator & ClassDecorator =>
  UseGuards(AdminGuard);
