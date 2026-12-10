// Tokens de link enviados por e-mail (primeiro acesso), sem depender da
// biblioteca. O token vai para o usuário; no banco só fica o hash, para quem
// lê o banco não conseguir usar o link. A infra usa `CryptoTokenGenerator`
// (256 bits aleatórios, SHA-256). Nos testes unitários, `FakeTokenGenerator`
// (test/cryptography).
export interface GeneratedToken {
  token: string;
  hash: string;
}

export abstract class TokenGenerator {
  /** Um token novo, imprevisível, e o hash dele. */
  abstract generate(): GeneratedToken;
  /** O hash de um token recebido, para procurar no banco. */
  abstract hash(token: string): string;
}
