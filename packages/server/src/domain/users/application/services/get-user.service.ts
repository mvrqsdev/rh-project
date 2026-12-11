import { type Either, left, right } from '../../../../core/either';
import { ResourceNotFoundError } from '../../../../core/errors/errors/resource-not-found-error';
import type { User } from '../../enterprise/entities/user';
import type { UsersRepository } from '../repositories/users-repository';

export interface GetUserRequest {
  userId: string;
}

export type GetUserResponse = Either<ResourceNotFoundError, { user: User }>;

export class GetUserService {
  constructor(private readonly usersRepository: UsersRepository) {}

  async execute({ userId }: GetUserRequest): Promise<GetUserResponse> {
    const user = await this.usersRepository.findById(userId);
    if (!user) {
      return left(new ResourceNotFoundError('Usuário não encontrado.'));
    }

    return right({ user });
  }
}
