// As sessões abertas de um usuário (cookies do navegador). A infra encerra
// pelo `SessionService` do `@nestjs/authentication`. Nos testes unitários,
// `FakeUserSessions` (test/auth).
export abstract class UserSessions {
  /** Encerra todas as sessões do usuário: ele precisa entrar de novo. */
  abstract revokeAll(userId: string): Promise<void>;
}
