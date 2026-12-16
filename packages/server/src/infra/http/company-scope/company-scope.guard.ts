import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ACTIVE_COMPANY_UNAVAILABLE } from '@rh/contracts';
import type { Request } from 'express';
import { CheckCompanyAccessService } from '../../../domain/users/application/services/check-company-access.service';
import type { User } from '../../../domain/users/enterprise/entities/user';
import { readActiveCompanyCookie } from './active-company-cookie';

type ScopedRequest = Request & {
  user?: User | null;
  activeCompanyId?: string;
};

/** O 403 que o web reconhece pelo `code` (`ACTIVE_COMPANY_UNAVAILABLE`). */
export function activeCompanyUnavailable(message: string): ForbiddenException {
  return new ForbiddenException({
    statusCode: 403,
    error: 'Forbidden',
    code: ACTIVE_COMPANY_UNAVAILABLE,
    message,
  });
}

// Escopo por empresa das rotas do RH. Roda depois do guard global do
// `@nestjs/authentication`, que já leu o usuário do banco nesta requisição.
// Exige a empresa ativa (cookie) vinculada ao usuário e ativa; senão, 403
// com o `code` ACTIVE_COMPANY_UNAVAILABLE. Admin não é exceção.
@Injectable()
export class CompanyScopeGuard implements CanActivate {
  constructor(private readonly checkCompanyAccess: CheckCompanyAccessService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<ScopedRequest>();
    if (!request.user) {
      // Só numa rota `@Public()` com `@CompanyScoped()`: erro de uso.
      throw new UnauthorizedException();
    }

    const companyId = readActiveCompanyCookie(request);
    if (!companyId) {
      throw activeCompanyUnavailable(
        'Nenhuma empresa selecionada. Escolha uma empresa.',
      );
    }

    const result = await this.checkCompanyAccess.execute({
      user: request.user,
      companyId,
    });
    if (result.isLeft()) {
      throw activeCompanyUnavailable(result.value.message);
    }

    request.activeCompanyId = result.value.company.id.toString();
    return true;
  }
}

/**
 * Rota (ou controller) com dados do RH: só com uma empresa ativa disponível
 * para o usuário. Receba o id com `@ActiveCompany()`.
 */
export const CompanyScoped = (): MethodDecorator & ClassDecorator =>
  UseGuards(CompanyScopeGuard);

/**
 * O id da empresa ativa, já conferido pelo `CompanyScopeGuard`. Services e
 * repositórios do RH recebem e filtram por ele (veja "Escopo por empresa" no
 * README).
 */
export const ActiveCompany = createParamDecorator(
  (_: unknown, context: ExecutionContext): string => {
    const { activeCompanyId } = context
      .switchToHttp()
      .getRequest<ScopedRequest>();
    if (!activeCompanyId) {
      throw new Error('@ActiveCompany() só funciona com @CompanyScoped().');
    }
    return activeCompanyId;
  },
);
