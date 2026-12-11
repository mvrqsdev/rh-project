import type {
  GeneratedToken,
  TokenGenerator,
} from '../../src/domain/users/application/cryptography/token-generator';

// Gerador previsível para os testes unitários: `token-1`, `token-2`, ... e o
// hash `hash:<token>`.
export class FakeTokenGenerator implements TokenGenerator {
  private count = 0;

  generate(): GeneratedToken {
    this.count += 1;
    const token = `token-${this.count}`;

    return { token, hash: this.hash(token) };
  }

  hash(token: string): string {
    return `hash:${token}`;
  }
}
