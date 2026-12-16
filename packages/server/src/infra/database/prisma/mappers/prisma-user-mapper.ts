import { UniqueEntityID } from '../../../../core/entities/unique-entity-id';
import { User } from '../../../../domain/users/enterprise/entities/user';
import { UserCompanyList } from '../../../../domain/users/enterprise/entities/user-company-list';
import type { Prisma, User as PrismaUser } from '../generated/client';

/** O usuário com os ids das empresas vinculadas (`include: { companies }`). */
export type PrismaUserWithCompanies = PrismaUser & {
  companies: { companyId: string }[];
};

/** Carrega os vínculos junto com o usuário: o agregado precisa deles. */
export const USER_INCLUDE = {
  companies: { select: { companyId: true } },
} satisfies Prisma.UserInclude;

// Converte entre a entidade de domínio e o modelo do Prisma. Os vínculos com
// empresas não entram no `toPrisma`: o repositório grava só a diferença da
// `UserCompanyList`. A última empresa usada também não: ela tem gravação
// própria (`saveLastCompany`), e o `save` de uma edição não pode desfazê-la.
export class PrismaUserMapper {
  static toDomain(raw: PrismaUserWithCompanies): User {
    return User.create(
      {
        name: raw.name,
        email: raw.email,
        passwordHash: raw.passwordHash,
        isAdmin: raw.isAdmin,
        status: raw.status,
        firstAccessToken:
          raw.firstAccessTokenHash && raw.firstAccessTokenExpiresAt
            ? {
                hash: raw.firstAccessTokenHash,
                expiresAt: raw.firstAccessTokenExpiresAt,
              }
            : null,
        companies: new UserCompanyList(
          raw.companies.map((link) => new UniqueEntityID(link.companyId)),
        ),
        lastCompanyId: raw.lastCompanyId
          ? new UniqueEntityID(raw.lastCompanyId)
          : null,
        createdAt: raw.createdAt,
        updatedAt: raw.updatedAt,
      },
      new UniqueEntityID(raw.id),
    );
  }

  static toPrisma(user: User): Prisma.UserUncheckedCreateInput {
    return {
      id: user.id.toString(),
      name: user.name,
      email: user.email,
      passwordHash: user.passwordHash,
      isAdmin: user.isAdmin,
      status: user.status,
      firstAccessTokenHash: user.firstAccessToken?.hash ?? null,
      firstAccessTokenExpiresAt: user.firstAccessToken?.expiresAt ?? null,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
}
