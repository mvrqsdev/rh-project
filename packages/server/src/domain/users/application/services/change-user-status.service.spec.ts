import { NotAllowedError } from '../../../../core/errors/errors/not-allowed-error';
import { ResourceNotFoundError } from '../../../../core/errors/errors/resource-not-found-error';
import { FakeUserSessions } from '../../../../../test/auth/fake-user-sessions';
import { makeUser } from '../../../../../test/factories/make-user';
import { InMemoryUsersRepository } from '../../../../../test/repositories/in-memory-users-repository';
import { ChangeUserStatusService } from './change-user-status.service';

describe('ChangeUserStatusService', () => {
  let users: InMemoryUsersRepository;
  let sessions: FakeUserSessions;
  let sut: ChangeUserStatusService;

  beforeEach(() => {
    users = new InMemoryUsersRepository();
    sessions = new FakeUserSessions();
    sut = new ChangeUserStatusService(users, sessions);
  });

  it('desativa e encerra as sessões; ativa de novo', async () => {
    const user = makeUser();
    await users.create(user);
    const userId = user.id.toString();

    await sut.execute({ actorId: 'admin', userId, isActive: false });
    expect(user.status).toBe('INACTIVE');
    expect(sessions.revoked).toEqual([userId]);

    await sut.execute({ actorId: 'admin', userId, isActive: true });
    expect(user.status).toBe('ACTIVE');
    expect(sessions.revoked).toEqual([userId]);
  });

  it('o admin não desativa a si mesmo', async () => {
    const admin = makeUser({ isAdmin: true });
    await users.create(admin);
    const userId = admin.id.toString();

    const result = await sut.execute({
      actorId: userId,
      userId,
      isActive: false,
    });

    expect(result.value).toBeInstanceOf(NotAllowedError);
    expect(admin.status).toBe('ACTIVE');
    expect(sessions.revoked).toEqual([]);
  });

  it('usuário que não existe: ResourceNotFoundError', async () => {
    const result = await sut.execute({
      actorId: 'admin',
      userId: 'x',
      isActive: false,
    });

    expect(result.value).toBeInstanceOf(ResourceNotFoundError);
  });
});
