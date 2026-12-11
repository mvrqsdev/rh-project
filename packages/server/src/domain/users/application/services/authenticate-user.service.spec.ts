import { ConcurrentUpdateError } from '../../../../core/errors/errors/concurrent-update-error';
import { FakePasswordHasher } from '../../../../../test/cryptography/fake-password-hasher';
import { InMemoryUsersRepository } from '../../../../../test/repositories/in-memory-users-repository';
import { User } from '../../enterprise/entities/user';
import { AuthenticateUserService } from './authenticate-user.service';
import { InvalidCredentialsError } from './errors/invalid-credentials-error';

describe('AuthenticateUserService', () => {
  let usersRepository: InMemoryUsersRepository;
  let hasher: FakePasswordHasher;
  let sut: AuthenticateUserService;

  beforeEach(() => {
    usersRepository = new InMemoryUsersRepository();
    hasher = new FakePasswordHasher();
    sut = new AuthenticateUserService(usersRepository, hasher);
  });

  async function givenUser(
    overrides: Partial<Parameters<typeof User.create>[0]> = {},
  ) {
    const user = User.create({
      name: 'Maria',
      email: 'maria@exemplo.com',
      passwordHash: 'hashed:senha-certa',
      ...overrides,
    });
    await usersRepository.create(user);
    return user;
  }

  it('autentica com e-mail e senha certos, aceitando o e-mail sem normalizar', async () => {
    const user = await givenUser();

    const result = await sut.execute({
      email: '  MARIA@exemplo.com ',
      password: 'senha-certa',
    });

    expect(result.isRight()).toBe(true);
    expect(result.isRight() && result.value.user.id.equals(user.id)).toBe(true);
  });

  it('recusa senha errada', async () => {
    await givenUser();

    const result = await sut.execute({
      email: 'maria@exemplo.com',
      password: 'senha-errada',
    });

    expect(result.isLeft()).toBe(true);
    expect(result.value).toBeInstanceOf(InvalidCredentialsError);
  });

  it('recusa e-mail sem conta, comparando a senha mesmo assim (tempo de resposta)', async () => {
    const result = await sut.execute({
      email: 'ninguem@exemplo.com',
      password: 'qualquer',
    });

    expect(result.value).toBeInstanceOf(InvalidCredentialsError);
    expect(hasher.verifyCalls).toEqual([
      { password: 'qualquer', hash: undefined },
    ]);
  });

  it('recusa usuário inativo com a mesma resposta, mesmo com a senha certa', async () => {
    await givenUser({ status: 'INACTIVE' });

    const result = await sut.execute({
      email: 'maria@exemplo.com',
      password: 'senha-certa',
    });

    expect(result.value).toBeInstanceOf(InvalidCredentialsError);
  });

  it('recusa usuário sem senha (antes do primeiro acesso)', async () => {
    await givenUser({ passwordHash: null });

    const result = await sut.execute({
      email: 'maria@exemplo.com',
      password: '',
    });

    expect(result.value).toBeInstanceOf(InvalidCredentialsError);
  });

  it('troca um hash de parâmetros antigos pelo atual no login', async () => {
    const user = await givenUser({ passwordHash: 'old:senha-certa' });

    const result = await sut.execute({
      email: 'maria@exemplo.com',
      password: 'senha-certa',
    });

    expect(result.isRight()).toBe(true);
    expect(
      (await usersRepository.findById(user.id.toString()))?.passwordHash,
    ).toBe('hashed:senha-certa');
  });

  it('o login vale mesmo se o rehash esbarrar numa alteração simultânea', async () => {
    await givenUser({ passwordHash: 'old:senha-certa' });
    jest
      .spyOn(usersRepository, 'save')
      .mockRejectedValueOnce(new ConcurrentUpdateError());

    const result = await sut.execute({
      email: 'maria@exemplo.com',
      password: 'senha-certa',
    });

    expect(result.isRight()).toBe(true);
  });

  it('não regrava o hash quando ele já é atual', async () => {
    const user = await givenUser();
    const save = jest.spyOn(usersRepository, 'save');

    await sut.execute({ email: 'maria@exemplo.com', password: 'senha-certa' });

    expect(save).not.toHaveBeenCalled();
    expect(user.updatedAt).toBeNull();
  });
});
