import { type Either, left, right } from '../../../../core/either';
import { NotAllowedError } from '../../../../core/errors/errors/not-allowed-error';
import { ResourceNotFoundError } from '../../../../core/errors/errors/resource-not-found-error';
import type { User } from '../../enterprise/entities/user';
import type { TokenGenerator } from '../cryptography/token-generator';
import type { UsersRepository } from '../repositories/users-repository';
import type { UserSessions } from '../sessions/user-sessions';
import { issueFirstAccessToken } from './first-access-token';

export interface ChangeUserStatusRequest {
  /** O admin que está mudando o status (id da sessão). */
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
// Desativar encerra as sessões abertas do usuário e derruba o link de
// primeiro acesso pendente. Mesmo sem isso ele já não passaria do guard (a
// sessão confere o status a cada request), mas assim nada volta a valer se
// ele for reativado. O admin não desativa a si mesmo.
//
// Reativar quem nunca definiu a senha devolve o usuário ao primeiro acesso,
// com um link novo por e-mail.
export class ChangeUserStatusService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly userSessions: UserSessions,
    private readonly tokenGenerator: TokenGenerator,
    private readonly now: () => Date = () => new Date(),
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
    // O id da URL pode vir em maiúsculas: compara e encerra sessões pelo id
    // canônico do usuário carregado.
    const id = user.id.toString();

    if (!isActive && id === actorId) {
      return left(
        new NotAllowedError('Você não pode desativar o seu próprio usuário.'),
      );
    }

    const wasInactive = user.status === 'INACTIVE';
    if (isActive && wasInactive) {
      user.activate();
      // Sem senha: voltou ao primeiro acesso, sem link (a desativação derrubou).
      if (!user.passwordHash) {
        user.resendFirstAccess(
          issueFirstAccessToken(this.tokenGenerator, this.now()),
        );
      }
      await this.usersRepository.save(user);
    }
    if (!isActive) {
      if (!wasInactive) {
        user.deactivate();
        await this.usersRepository.save(user);
      }
      // Também quando já estava inativo: repetir o pedido encerra o que
      // tiver sobrado de uma tentativa que falhou depois do save.
      await this.userSessions.revokeAll(id);
    }

    return right({ user });
  }
}
