import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type {
  GeneratedToken,
  TokenGenerator,
} from '../../domain/users/application/cryptography/token-generator';

// 256 bits aleatórios em base64url (43 caracteres, cabe numa URL sem
// escapar) e o SHA-256 em hexadecimal. Um hash rápido basta: o token é
// aleatório, não uma senha, e não dá para adivinhar por força bruta.
@Injectable()
export class CryptoTokenGenerator implements TokenGenerator {
  generate(): GeneratedToken {
    const token = randomBytes(32).toString('base64url');

    return { token, hash: this.hash(token) };
  }

  hash(token: string): string {
    return createHash('sha256').update(token, 'utf8').digest('hex');
  }
}
