import { CryptoTokenGenerator } from './crypto-token-generator';

describe('CryptoTokenGenerator', () => {
  const sut = new CryptoTokenGenerator();

  it('gera 256 bits em base64url e o SHA-256 em hexadecimal', () => {
    const { token, hash } = sut.generate();

    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(sut.hash(token)).toBe(hash);
  });

  it('nunca repete o token', () => {
    const tokens = new Set(
      Array.from({ length: 100 }, () => sut.generate().token),
    );

    expect(tokens.size).toBe(100);
  });
});
