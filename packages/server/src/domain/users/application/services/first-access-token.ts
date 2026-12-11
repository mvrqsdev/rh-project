import type { IssuedFirstAccessToken } from '../../enterprise/entities/user';
import type { TokenGenerator } from '../cryptography/token-generator';

/** Quanto tempo vale o link de primeiro acesso. */
export const FIRST_ACCESS_TOKEN_TTL_MS = 48 * 60 * 60 * 1000;

/** Um link de primeiro acesso novo, que vence em 48h. */
export function issueFirstAccessToken(
  tokenGenerator: TokenGenerator,
  now: Date,
): IssuedFirstAccessToken {
  const { token, hash } = tokenGenerator.generate();

  return {
    token,
    hash,
    expiresAt: new Date(now.getTime() + FIRST_ACCESS_TOKEN_TTL_MS),
  };
}
