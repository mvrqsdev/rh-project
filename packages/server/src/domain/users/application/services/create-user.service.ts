import { type Either, left, right } from '../../../../core/either';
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

export interface CreateUserRequest {
  name: string;
  email: string;
  isAdmin: boolean;
  /** Empresas ativas que o usuário pode acessar. */
  companyIds: string[];
}

export type CreateUserResponse = Either<
  InvalidUserNameError | UserAlreadyExistsError | InvalidUserCompaniesError,
  { user: User }
>;

// Cadastro feito por um admin. O usuário nasce pendente, sem senha, e recebe
// por e-mail o link de primeiro acesso (o evento vai no outbox, na mesma
// transação do cadastro).
export class CreateUserService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly companiesRepository: CompaniesRepository,
    private readonly tokenGenerator: TokenGenerator,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute({
    name,
    email,
    isAdmin,
    companyIds,
  }: CreateUserRequest): Promise<CreateUserResponse> {
    if (!isValidUserName(name)) {
      return left(new InvalidUserNameError());
    }

    const normalizedEmail = User.normalizeEmail(email);
    if (await this.usersRepository.findByEmail(normalizedEmail)) {
      return left(new UserAlreadyExistsError(normalizedEmail));
    }

    const companies = await resolveUserCompanies(
      this.companiesRepository,
      companyIds,
    );
    if (companies.isLeft()) {
      return left(companies.value);
    }

    const user = User.invite(
      { name, email, isAdmin, companyIds: companies.value },
      issueFirstAccessToken(this.tokenGenerator, this.now()),
    );
    try {
      await this.usersRepository.create(user);
    } catch (error) {
      // Outro cadastro do mesmo e-mail ganhou a corrida (índice único).
      if (error instanceof UserAlreadyExistsError) {
        return left(error);
      }
      throw error;
    }

    return right({ user });
  }
}
