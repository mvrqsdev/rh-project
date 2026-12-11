import { FakePasswordHasher } from '../../../../../test/cryptography/fake-password-hasher';
import { FakeTokenGenerator } from '../../../../../test/cryptography/fake-token-generator';
import { InMemoryUsersRepository } from '../../../../../test/repositories/in-memory-users-repository';
import { User } from '../../enterprise/entities/user';
import { CompleteFirstAccessService } from './complete-first-access.service';
import { InvalidFirstAccessTokenError } from './errors/invalid-first-access-token-error';

describe('CompleteFirstAccessService', () => {
  let now: Date;
  let users: InMemoryUsersRepository;
  let sut: CompleteFirstAccessService;
  let user: User;

  beforeEach(async () => {
    now = new Date('2026-12-10T12:00:00.000Z');
    users = new InMemoryUsersRepository();
    sut = new CompleteFirstAccessService(
      users,
      new FakeTokenGenerator(),
      new FakePasswordHasher(),
      () => now,
    );
    user = User.invite(
      {
        name: 'Maria',
        email: 'maria@exemplo.com',
        isAdmin: false,
        companyIds: [],
      },
      {
        token: 'abc',
        hash: 'hash:abc',
        expiresAt: new Date('2026-12-12T12:00:00.000Z'),
      },
    );
    await users.create(user);
  });

  it('define a senha, ativa e gasta o link', async () => {
    const result = await sut.execute({
      token: 'abc',
      password: 'senha-nova-1',
    });

    expect(result.isRight()).toBe(true);
    expect(user.status).toBe('ACTIVE');
    expect(user.passwordHash).toBe('hashed:senha-nova-1');

    const again = await sut.execute({ token: 'abc', password: 'outra-senha' });
    expect(again.value).toBeInstanceOf(InvalidFirstAccessTokenError);
    expect(user.passwordHash).toBe('hashed:senha-nova-1');
  });

  it.each([
    ['desconhecido', 'outro'],
    ['vazio', ''],
  ])('recusa token %s', async (_, token) => {
    const result = await sut.execute({ token, password: 'senha-nova-1' });

    expect(result.value).toBeInstanceOf(InvalidFirstAccessTokenError);
    expect(user.status).toBe('PENDING_FIRST_ACCESS');
  });

  it('recusa link vencido', async () => {
    now = new Date('2026-12-12T12:00:00.000Z');

    const result = await sut.execute({
      token: 'abc',
      password: 'senha-nova-1',
    });

    expect(result.value).toBeInstanceOf(InvalidFirstAccessTokenError);
  });

  it('recusa o link de um usuário desativado', async () => {
    user.deactivate();

    const result = await sut.execute({
      token: 'abc',
      password: 'senha-nova-1',
    });

    expect(result.value).toBeInstanceOf(InvalidFirstAccessTokenError);
    expect(user.passwordHash).toBeNull();
  });
});
