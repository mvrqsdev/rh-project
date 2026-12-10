import { ResourceNotFoundError } from '../../../../core/errors/errors/resource-not-found-error';
import { FakeTokenGenerator } from '../../../../../test/cryptography/fake-token-generator';
import { makeUser } from '../../../../../test/factories/make-user';
import { InMemoryUsersRepository } from '../../../../../test/repositories/in-memory-users-repository';
import { User } from '../../enterprise/entities/user';
import { FIRST_ACCESS_RESENT } from '../../enterprise/events/first-access-issued';
import { FirstAccessNotPendingError } from './errors/first-access-not-pending-error';
import { ResendFirstAccessService } from './resend-first-access.service';

describe('ResendFirstAccessService', () => {
  const now = new Date('2026-12-10T12:00:00.000Z');
  let users: InMemoryUsersRepository;
  let sut: ResendFirstAccessService;

  beforeEach(() => {
    users = new InMemoryUsersRepository();
    sut = new ResendFirstAccessService(
      users,
      new FakeTokenGenerator(),
      () => now,
    );
  });

  function pendingUser(): User {
    return User.invite(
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
  }

  it('troca o link (o anterior deixa de valer) e grava o e-mail no outbox', async () => {
    const user = pendingUser();
    await users.create(user);
    users.outbox.messages.length = 0;

    const result = await sut.execute({ userId: user.id.toString() });

    expect(result.isRight()).toBe(true);
    expect(user.canCompleteFirstAccess('hash:antigo', now)).toBe(false);
    expect(user.canCompleteFirstAccess('hash:token-1', now)).toBe(true);
    expect(user.firstAccessToken?.expiresAt).toEqual(
      new Date('2026-12-12T12:00:00.000Z'),
    );
    expect(users.outbox.ofTopic(FIRST_ACCESS_RESENT)).toHaveLength(1);
  });

  it('recusa quem já fez o primeiro acesso', async () => {
    const user = makeUser();
    await users.create(user);

    const result = await sut.execute({ userId: user.id.toString() });

    expect(result.value).toBeInstanceOf(FirstAccessNotPendingError);
  });

  it('recusa usuário inativo', async () => {
    const user = pendingUser();
    user.deactivate();
    await users.create(user);
    users.outbox.messages.length = 0;

    const result = await sut.execute({ userId: user.id.toString() });

    expect(result.value).toBeInstanceOf(FirstAccessNotPendingError);
    expect(users.outbox.messages).toEqual([]);
  });

  it('usuário que não existe: ResourceNotFoundError', async () => {
    const result = await sut.execute({ userId: 'x' });

    expect(result.value).toBeInstanceOf(ResourceNotFoundError);
  });
});
