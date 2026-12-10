import {
  type ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { User } from '../../domain/users/enterprise/entities/user';
import { AdminGuard } from './admin.guard';

function contextWith(user: User | null | undefined): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

describe('AdminGuard', () => {
  const guard = new AdminGuard();

  it('libera o administrador', () => {
    const admin = User.create({
      name: 'Admin',
      email: 'admin@rh.local',
      isAdmin: true,
    });

    expect(guard.canActivate(contextWith(admin))).toBe(true);
  });

  it('recusa quem não é administrador com 403', () => {
    const user = User.create({ name: 'Maria', email: 'maria@exemplo.com' });

    expect(() => guard.canActivate(contextWith(user))).toThrow(
      ForbiddenException,
    );
  });

  it('recusa sem usuário com 401', () => {
    expect(() => guard.canActivate(contextWith(null))).toThrow(
      UnauthorizedException,
    );
  });
});
