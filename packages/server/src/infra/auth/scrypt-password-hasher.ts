import { Injectable } from '@nestjs/common';
import { PasswordHasher as AuthenticationPasswordHasher } from '@nestjs/authentication';
import type { PasswordHasher } from '../../domain/users/application/cryptography/password-hasher';

// O `PasswordHasher` do domínio sobre o do `@nestjs/authentication` (scrypt,
// parâmetros da OWASP). É o mesmo hasher que o reset de senha do pacote usa,
// então login e reset gravam e conferem o mesmo formato.
@Injectable()
export class ScryptPasswordHasher implements PasswordHasher {
  constructor(private readonly hasher: AuthenticationPasswordHasher) {}

  hash(password: string): Promise<string> {
    return this.hasher.hash(password);
  }

  verify(password: string, hash: string | null | undefined): Promise<boolean> {
    return this.hasher.verify(password, hash);
  }

  needsRehash(hash: string): boolean {
    return this.hasher.needsRehash(hash);
  }
}
