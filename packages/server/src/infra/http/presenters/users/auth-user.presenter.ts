import type { SessionResponse } from '@rh/contracts';
import type { User } from '../../../../domain/users/enterprise/entities/user';

// O usuário logado na resposta do login e do /auth/me. Nunca leva o hash da
// senha nem o status: só o que o web usa.
export class AuthUserPresenter {
  static toHTTP(user: User): SessionResponse {
    return {
      user: {
        id: user.id.toString(),
        name: user.name,
        email: user.email,
        isAdmin: user.isAdmin,
      },
    };
  }
}
