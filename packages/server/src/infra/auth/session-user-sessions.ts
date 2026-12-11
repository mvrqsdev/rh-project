import { Injectable } from '@nestjs/common';
import { SessionService } from '@nestjs/authentication';
import type { UserSessions } from '../../domain/users/application/sessions/user-sessions';

// Encerra as sessões pelo `SessionService` do `@nestjs/authentication`. Não
// mexe no cookie de quem está fazendo a requisição (o admin).
@Injectable()
export class SessionUserSessions implements UserSessions {
  constructor(private readonly sessions: SessionService) {}

  revokeAll(userId: string): Promise<void> {
    return this.sessions.revokeAll(userId);
  }
}
