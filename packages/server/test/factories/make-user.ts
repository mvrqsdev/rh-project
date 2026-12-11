import type { UniqueEntityID } from '../../src/core/entities/unique-entity-id';
import {
  User,
  type UserProps,
} from '../../src/domain/users/enterprise/entities/user';

let sequence = 0;

/**
 * Um usuário ativo (com senha), com e-mail único; `override` troca o que o
 * teste precisa.
 */
export function makeUser(
  override: Partial<UserProps> = {},
  id?: UniqueEntityID,
): User {
  sequence += 1;

  return User.create(
    {
      name: 'Maria Silva',
      email: `maria${sequence}@exemplo.com`,
      passwordHash: 'hashed:senha-antiga',
      ...override,
    },
    id,
  );
}
