import {
  type CanActivate,
  ConflictException,
  createParamDecorator,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import {
  ACTIVE_COMPANY_CHANGED,
  ACTIVE_COMPANY_HEADER,
  ACTIVE_COMPANY_UNAVAILABLE,
} from '@rh/contracts';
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

/** O 409 de quando a tela mostra outra empresa que não a do cookie. */
export function activeCompanyChanged(): ConflictException {
  return new ConflictException({
    statusCode: 409,
    error: 'Conflict',
    code: ACTIVE_COMPANY_CHANGED,
    message:
      'A empresa foi trocada em outra aba. A tela vai mostrar a empresa atual.',
  });
}

// Escopo por empresa das rotas do RH. Roda depois do guard global do
// `@nestjs/authentication`, que já leu o usuário do banco nesta requisição.
// Exige a empresa ativa (cookie) vinculada ao usuário e ativa; senão, 403
// com o `code` ACTIVE_COMPANY_UNAVAILABLE. Admin não é exceção.
//
// O cookie é um só para todas as abas. Se a requisição diz qual empresa a
// tela mostra (`X-Active-Company`) e ela não é a do cookie (o usuário
// trocou em outra aba), responde 409 ACTIVE_COMPANY_CHANGED: nada é lido nem
// gravado na empresa que a tela não está mostrando.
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

    const activeCompanyId = result.value.company.id.toString();
    const shown = request.header(ACTIVE_COMPANY_HEADER);
    if (shown !== undefined && shown.toLowerCase() !== activeCompanyId) {
      throw activeCompanyChanged();
    }

    request.activeCompanyId = activeCompanyId;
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
