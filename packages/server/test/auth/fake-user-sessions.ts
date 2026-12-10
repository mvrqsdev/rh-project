import type { UserSessions } from '../../src/domain/users/application/sessions/user-sessions';

// Grava de quem as sessões foram encerradas, para o teste conferir.
export class FakeUserSessions implements UserSessions {
  readonly revoked: string[] = [];

  revokeAll(userId: string): Promise<void> {
    this.revoked.push(userId);
    return Promise.resolve();
  }
}
