import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  SessionCookieProvider,
  type SessionRecord,
} from '@nestjs/authentication';
import { UsersRepository } from '../../domain/users/application/repositories/users-repository';
import type { User } from '../../domain/users/enterprise/entities/user';

// Autentica o navegador pela sessão do cookie. Lê o usuário a cada request:
// um usuário apagado ou inativado perde o acesso na hora (o pacote encerra a
// sessão quando `validate` devolve `null`).
@Injectable()
export class SessionAuth extends SessionCookieProvider<User> {
  constructor(
    private readonly usersRepository: UsersRepository,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  protected async validate(session: SessionRecord): Promise<User | null> {
    const user = await this.usersRepository.findById(session.userId);

    return user?.isActive ? user : null;
  }
}
