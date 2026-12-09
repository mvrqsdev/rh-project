// Hash de senha, sem depender da biblioteca. A infra usa o `PasswordHasher`
// do `@nestjs/authentication` (scrypt). Nos testes unitários,
// `FakePasswordHasher` (test/cryptography).
export abstract class PasswordHasher {
  abstract hash(password: string): Promise<string>;
  /**
   * Compara em tempo constante. Com `hash` `null` ou `undefined` (usuário
   * que não existe ou sem senha), compara com um hash falso e responde
   * `false`: o tempo de resposta não revela quais e-mails têm conta.
   */
  abstract verify(
    password: string,
    hash: string | null | undefined,
  ): Promise<boolean>;
  /** O hash foi feito com parâmetros mais fracos que os atuais. */
  abstract needsRehash(hash: string): boolean;
}
