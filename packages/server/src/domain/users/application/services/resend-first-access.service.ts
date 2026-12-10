import { type Either, left, right } from '../../../../core/either';
import { ResourceNotFoundError } from '../../../../core/errors/errors/resource-not-found-error';
import type { User } from '../../enterprise/entities/user';
import type { TokenGenerator } from '../cryptography/token-generator';
import type { UsersRepository } from '../repositories/users-repository';
import { FirstAccessNotPendingError } from './errors/first-access-not-pending-error';
import { issueFirstAccessToken } from './first-access-token';

export interface ResendFirstAccessRequest {
  userId: string;
}

export type ResendFirstAccessResponse = Either<
  ResourceNotFoundError | FirstAccessNotPendingError,
  { user: User }
>;

// Manda um link de primeiro acesso novo, que vale 48h. O anterior deixa de
// valer na hora, mesmo que ainda não tenha vencido.
export class ResendFirstAccessService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly tokenGenerator: TokenGenerator,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute({
    userId,
  }: ResendFirstAccessRequest): Promise<ResendFirstAccessResponse> {
    const user = await this.usersRepository.findById(userId);
    if (!user) {
      return left(new ResourceNotFoundError('Usuário não encontrado.'));
    }

    if (user.status === 'INACTIVE') {
      return left(
        new FirstAccessNotPendingError(
          'Ative o usuário antes de reenviar o primeiro acesso.',
        ),
      );
    }
    if (user.status !== 'PENDING_FIRST_ACCESS') {
      return left(new FirstAccessNotPendingError());
    }

    user.resendFirstAccess(
      issueFirstAccessToken(this.tokenGenerator, this.now()),
    );
    await this.usersRepository.save(user);

    return right({ user });
  }
}
