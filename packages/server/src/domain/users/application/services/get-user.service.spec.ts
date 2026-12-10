import { ResourceNotFoundError } from '../../../../core/errors/errors/resource-not-found-error';
import { makeUser } from '../../../../../test/factories/make-user';
import { InMemoryUsersRepository } from '../../../../../test/repositories/in-memory-users-repository';
import { GetUserService } from './get-user.service';

describe('GetUserService', () => {
  it('busca pelo id, ou ResourceNotFoundError', async () => {
    const users = new InMemoryUsersRepository();
    const sut = new GetUserService(users);
    const user = makeUser();
    await users.create(user);

    expect((await sut.execute({ userId: user.id.toString() })).value).toEqual({
      user,
    });
    expect((await sut.execute({ userId: 'x' })).value).toBeInstanceOf(
      ResourceNotFoundError,
    );
  });
});
