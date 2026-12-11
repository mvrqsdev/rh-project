import { type Either, left, right } from '../../../../core/either';
import { NotAllowedError } from '../../../../core/errors/errors/not-allowed-error';
import { ResourceNotFoundError } from '../../../../core/errors/errors/resource-not-found-error';
import type { CompaniesRepository } from '../../../companies/application/repositories/companies-repository';
import { User } from '../../enterprise/entities/user';
import type { TokenGenerator } from '../cryptography/token-generator';
import type { UsersRepository } from '../repositories/users-repository';
import type { InvalidUserCompaniesError } from './errors/invalid-user-companies-error';
import {
  InvalidUserNameError,
  isValidUserName,
} from './errors/invalid-user-name-error';
import { UserAlreadyExistsError } from './errors/user-already-exists-error';
import { issueFirstAccessToken } from './first-access-token';
import { resolveUserCompanies } from './user-companies';

export interface EditUserRequest {
  /** O admin que está editando. */
  actorId: string;
  userId: string;
  name: string;
  email: string;
  isAdmin: boolean;
  companyIds: string[];
}

export type EditUserResponse = Either<
  | ResourceNotFoundError
  | InvalidUserNameError
  | UserAlreadyExistsError
  | InvalidUserCompaniesError
  | NotAllowedError,
  { user: User }
>;

// Edita nome, e-mail, perfil de administrador e empresas. O admin não tira o
// próprio perfil de administrador: o sistema nunca fica sem quem o mantenha.
//
// Trocar o e-mail de quem ainda não fez o primeiro acesso manda um link novo
// para o endereço novo (o anterior deixa de valer).
export class EditUserService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly companiesRepository: CompaniesRepository,
    private readonly tokenGenerator: TokenGenerator,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute({
    actorId,
    userId,
    name,
    email,
    isAdmin,
    companyIds,
  }: EditUserRequest): Promise<EditUserResponse> {
    const user = await this.usersRepository.findById(userId);
    if (!user) {
      return left(new ResourceNotFoundError('Usuário não encontrado.'));
    }

    if (!isValidUserName(name)) {
      return left(new InvalidUserNameError());
    }

    // O id da URL pode vir em maiúsculas: compara com o id canônico.
    if (user.id.toString() === actorId && user.isAdmin && !isAdmin) {
      return left(
        new NotAllowedError(
          'Você não pode remover o seu próprio perfil de administrador.',
        ),
      );
    }

    const normalizedEmail = User.normalizeEmail(email);
    const emailChanged = normalizedEmail !== user.email;
    if (emailChanged) {
      const other = await this.usersRepository.findByEmail(normalizedEmail);
      if (other && !other.id.equals(user.id)) {
        return left(new UserAlreadyExistsError(normalizedEmail));
      }
    }

    const companies = await resolveUserCompanies(
      this.companiesRepository,
      companyIds,
      user.companyIds,
    );
    if (companies.isLeft()) {
      return left(companies.value);
    }

    if (name.trim() !== user.name) {
      user.rename(name);
    }
    if (isAdmin !== user.isAdmin) {
      user.changeAdmin(isAdmin);
    }
    if (!sameIds(companies.value, user.companyIds)) {
      user.changeCompanies(companies.value);
    }
    if (emailChanged) {
      user.changeEmail(normalizedEmail);
      if (user.status === 'PENDING_FIRST_ACCESS') {
        user.resendFirstAccess(
          issueFirstAccessToken(this.tokenGenerator, this.now()),
        );
      }
    }

    try {
      await this.usersRepository.save(user);
    } catch (error) {
      // Outro usuário pegou o e-mail entre a busca e o save (índice único).
      if (error instanceof UserAlreadyExistsError) {
        return left(error);
      }
      throw error;
    }

    return right({ user });
  }
}

function sameIds(
  a: readonly { toString(): string }[],
  b: readonly { toString(): string }[],
): boolean {
  const left = new Set(a.map(String));
  return left.size === b.length && b.every((id) => left.has(String(id)));
}
