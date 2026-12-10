import type { PasswordHasher } from '../../src/domain/users/application/cryptography/password-hasher';

// Hasher previsível para os testes unitários: `hashed:<senha>`. Grava as
// chamadas de `verify`, para conferir que o service sempre compara (mesmo
// sem usuário). `needsRehash` responde `true` para hashes com o prefixo
// `old:`, como um hash de parâmetros antigos.
export class FakePasswordHasher implements PasswordHasher {
  readonly verifyCalls: {
    password: string;
    hash: string | null | undefined;
  }[] = [];

  hash(password: string): Promise<string> {
    return Promise.resolve(`hashed:${password}`);
  }

  verify(password: string, hash: string | null | undefined): Promise<boolean> {
    this.verifyCalls.push({ password, hash });
    if (!hash) {
      return Promise.resolve(false);
    }

    return Promise.resolve(
      hash === `hashed:${password}` || hash === `old:${password}`,
    );
  }

  needsRehash(hash: string): boolean {
    return hash.startsWith('old:');
  }
}
