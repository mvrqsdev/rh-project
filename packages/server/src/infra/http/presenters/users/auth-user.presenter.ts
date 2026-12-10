import type { SessionResponse } from '@rh/contracts';
import type { Company } from '../../../../domain/companies/enterprise/entities/company';
import type { User } from '../../../../domain/users/enterprise/entities/user';

// O usuário logado na resposta do login, do primeiro acesso e do /auth/me.
// Nunca leva o hash da senha nem o status: só o que o web usa. As empresas
// vêm carregadas antes (`UserCompanies`); entram só as ativas, porque o
// usuário não trabalha numa empresa desativada.
export class AuthUserPresenter {
  static toHTTP(
    user: User,
    companies: ReadonlyMap<string, Company>,
  ): SessionResponse {
    return {
      user: {
        id: user.id.toString(),
        name: user.name,
        email: user.email,
        isAdmin: user.isAdmin,
        companies: user.companyIds
          .map((id) => companies.get(id.toString()))
          .filter(
            (company): company is Company =>
              company !== undefined && company.isActive,
          )
          .sort(
            (a, b) =>
              a.name.localeCompare(b.name, 'pt-BR') ||
              a.id.toString().localeCompare(b.id.toString()),
          )
          .map((company) => ({
            id: company.id.toString(),
            name: company.name,
          })),
      },
    };
  }
}
