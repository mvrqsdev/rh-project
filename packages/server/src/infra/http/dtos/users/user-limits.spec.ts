import {
  MAX_USER_NAME_LENGTH,
  MAX_USERS_PAGE,
  MAX_USERS_PER_PAGE,
} from '@rh/contracts';
import { MAX_USER_NAME_LENGTH as DOMAIN_MAX_NAME } from '../../../../domain/users/application/services/errors/invalid-user-name-error';
import {
  MAX_USERS_PAGE as DOMAIN_MAX_PAGE,
  MAX_USERS_PER_PAGE as DOMAIN_MAX_PER_PAGE,
} from '../../../../domain/users/application/services/list-users.service';

// O domínio não importa o `@rh/contracts`: os limites ficam escritos nos
// dois. Este teste falha se um mudar sem o outro.
describe('limites de usuário: contrato e domínio', () => {
  it('são os mesmos', () => {
    expect(MAX_USER_NAME_LENGTH).toBe(DOMAIN_MAX_NAME);
    expect(MAX_USERS_PAGE).toBe(DOMAIN_MAX_PAGE);
    expect(MAX_USERS_PER_PAGE).toBe(DOMAIN_MAX_PER_PAGE);
  });
});
