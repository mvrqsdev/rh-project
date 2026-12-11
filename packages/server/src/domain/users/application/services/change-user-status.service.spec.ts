import { NotAllowedError } from '../../../../core/errors/errors/not-allowed-error';
import { ResourceNotFoundError } from '../../../../core/errors/errors/resource-not-found-error';
import { FakeUserSessions } from '../../../../../test/auth/fake-user-sessions';
import { FakeTokenGenerator } from '../../../../../test/cryptography/fake-token-generator';
import { makeUser } from '../../../../../test/factories/make-user';
import { InMemoryUsersRepository } from '../../../../../test/repositories/in-memory-users-repository';
import { User } from '../../enterprise/entities/user';
import { FIRST_ACCESS_RESENT } from '../../enterprise/events/first-access-issued';
import { ChangeUserStatusService } from './change-user-status.service';

describe('ChangeUserStatusService', () => {
  const now = new Date('2026-12-10T12:00:00.000Z');
  let users: InMemoryUsersRepository;
  let sessions: FakeUserSessions;
  let sut: ChangeUserStatusService;

  beforeEach(() => {
    users = new InMemoryUsersRepository();
    sessions = new FakeUserSessions();
    sut = new ChangeUserStatusService(
      users,
      sessions,
      new FakeTokenGenerator(),
      () => now,
    );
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
    expect(users.outbox.messages).toEqual([]);
  });

  it('desativar derruba o link pendente; reativar manda um link novo', async () => {
    const user = User.invite(
      {
        name: 'Maria',
        email: 'maria@exemplo.com',
        isAdmin: false,
        companyIds: [],
      },
      {
        token: 'antigo',
        hash: 'hash:antigo',
        expiresAt: new Date('2026-12-11'),
      },
    );
    await users.create(user);
    users.outbox.messages.length = 0;
    const userId = user.id.toString();

    await sut.execute({ actorId: 'admin', userId, isActive: false });
    expect(user.firstAccessToken).toBeNull();

    await sut.execute({ actorId: 'admin', userId, isActive: true });
    expect(user.status).toBe('PENDING_FIRST_ACCESS');
    expect(user.canCompleteFirstAccess('hash:antigo', now)).toBe(false);
    expect(user.canCompleteFirstAccess('hash:token-1', now)).toBe(true);
    expect(users.outbox.ofTopic(FIRST_ACCESS_RESENT)).toHaveLength(1);
  });

  it('o admin não desativa a si mesmo, nem com o id em maiúsculas', async () => {
    const admin = makeUser({ isAdmin: true });
    await users.create(admin);
    const id = admin.id.toString();

    for (const userId of [id, id.toUpperCase()]) {
      const result = await sut.execute({
        actorId: id,
        userId,
        isActive: false,
      });

      expect(result.value).toBeInstanceOf(NotAllowedError);
    }
    expect(admin.status).toBe('ACTIVE');
    expect(sessions.revoked).toEqual([]);
  });

  it('encerra as sessões pelo id canônico, mesmo com o id da URL em maiúsculas', async () => {
    const user = makeUser();
    await users.create(user);

    await sut.execute({
      actorId: 'admin',
      userId: user.id.toString().toUpperCase(),
      isActive: false,
    });

    expect(sessions.revoked).toEqual([user.id.toString()]);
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
