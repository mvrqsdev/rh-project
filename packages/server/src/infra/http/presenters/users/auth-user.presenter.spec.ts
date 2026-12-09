import { sessionResponseSchema } from '@rh/contracts';
import { User } from '../../../../domain/users/enterprise/entities/user';
import { AuthUserPresenter } from './auth-user.presenter';

describe('AuthUserPresenter', () => {
  it('segue o contrato e não expõe o hash da senha', () => {
    const user = User.create({
      name: 'Maria',
      email: 'maria@empresa.com.br',
      passwordHash: 'hash-secreto',
      isAdmin: true,
    });

    const body = AuthUserPresenter.toHTTP(user);

    expect(sessionResponseSchema.parse(body)).toEqual({
      user: {
        id: user.id.toString(),
        name: 'Maria',
        email: 'maria@empresa.com.br',
        isAdmin: true,
      },
    });
    expect(JSON.stringify(body)).not.toContain('hash-secreto');
  });
});
