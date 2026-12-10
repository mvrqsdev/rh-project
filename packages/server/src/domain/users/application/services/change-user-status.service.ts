import { type Either, left, right } from '../../../../core/either';
import { NotAllowedError } from '../../../../core/errors/errors/not-allowed-error';
import { ResourceNotFoundError } from '../../../../core/errors/errors/resource-not-found-error';
import type { User } from '../../enterprise/entities/user';
import type { UsersRepository } from '../repositories/users-repository';
import type { UserSessions } from '../sessions/user-sessions';

export interface ChangeUserStatusRequest {
  /** O admin que está mudando o status. */
  actorId: string;
  userId: string;
  isActive: boolean;
}

export type ChangeUserStatusResponse = Either<
  ResourceNotFoundError | NotAllowedError,
  { user: User }
>;

// Ativa ou desativa. Usuário não é excluído: o histórico fica.
//
// Desativar encerra as sessões abertas do usuário. Mesmo sem isso ele já não
// passaria do guard (a sessão confere o status a cada request), mas assim as
// sessões não ficam esquecidas no banco. O admin não desativa a si mesmo.
//
// Ativar quem nunca definiu a senha devolve o usuário ao primeiro acesso.
export class ChangeUserStatusService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly userSessions: UserSessions,
  ) {}

  async execute({
    actorId,
    userId,
    isActive,
  }: ChangeUserStatusRequest): Promise<ChangeUserStatusResponse> {
    const user = await this.usersRepository.findById(userId);
    if (!user) {
      return left(new ResourceNotFoundError('Usuário não encontrado.'));
    }

    if (!isActive && actorId === userId) {
      return left(
        new NotAllowedError('Você não pode desativar o seu próprio usuário.'),
      );
    }

    const wasInactive = user.status === 'INACTIVE';
    if (isActive && wasInactive) {
      user.activate();
      await this.usersRepository.save(user);
    }
    if (!isActive) {
      if (!wasInactive) {
        user.deactivate();
        await this.usersRepository.save(user);
      }
      // Também quando já estava inativo: repetir o pedido encerra o que
      // tiver sobrado de uma tentativa que falhou depois do save.
      await this.userSessions.revokeAll(userId);
    }

    return right({ user });
  }
}
