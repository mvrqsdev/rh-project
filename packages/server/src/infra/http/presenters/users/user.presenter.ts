import type { UserDTO, UserStatus as HttpUserStatus } from '@rh/contracts';
import type { Company } from '../../../../domain/companies/enterprise/entities/company';
import type {
  User,
  UserStatus,
} from '../../../../domain/users/enterprise/entities/user';

const STATUS: Record<UserStatus, HttpUserStatus> = {
  PENDING_FIRST_ACCESS: 'pending',
  ACTIVE: 'active',
  INACTIVE: 'inactive',
};

/** O status do contrato (`pending`, `active`, `inactive`) no do domínio. */
export function toDomainUserStatus(status: HttpUserStatus): UserStatus {
  const found = (Object.keys(STATUS) as UserStatus[]).find(
    (key) => STATUS[key] === status,
  );
  if (!found) {
    throw new Error(`Status desconhecido: ${status}`);
  }
  return found;
}

// O usuário nas respostas (contrato `userSchema`). Nunca leva o hash da
// senha nem o do link de primeiro acesso. As empresas vêm carregadas antes
// (`UserCompanies`): o presenter só monta o objeto.
export class UserPresenter {
  static toHTTP(user: User, companies: ReadonlyMap<string, Company>): UserDTO {
    return {
      id: user.id.toString(),
      name: user.name,
      email: user.email,
      isAdmin: user.isAdmin,
      status: STATUS[user.status],
      companies: user.companyIds
        .map((id) => companies.get(id.toString()))
        .filter((company): company is Company => company !== undefined)
        .sort(
          (a, b) =>
            a.name.localeCompare(b.name, 'pt-BR') ||
            a.id.toString().localeCompare(b.id.toString()),
        )
        .map((company) => ({
          id: company.id.toString(),
          name: company.name,
          isActive: company.isActive,
        })),
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt?.toISOString() ?? null,
    };
  }
}
