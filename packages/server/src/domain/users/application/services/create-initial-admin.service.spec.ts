import { FakePasswordHasher } from '../../../../../test/cryptography/fake-password-hasher';
import { InMemoryUsersRepository } from '../../../../../test/repositories/in-memory-users-repository';
import { User } from '../../enterprise/entities/user';
import { CreateInitialAdminService } from './create-initial-admin.service';
import { AdminEmailInUseError } from './errors/admin-email-in-use-error';

describe('CreateInitialAdminService', () => {
  let usersRepository: InMemoryUsersRepository;
  let sut: CreateInitialAdminService;

  const ADMIN = {
    name: 'Administrador',
    email: 'Admin@RH.local',
    password: 'senha-do-admin',
  };

  beforeEach(() => {
    usersRepository = new InMemoryUsersRepository();
    sut = new CreateInitialAdminService(
      usersRepository,
      new FakePasswordHasher(),
    );
  });

  it('cria o administrador com a senha em hash e o e-mail normalizado', async () => {
    const result = await sut.execute(ADMIN);

    expect(result.isRight() && result.value.created).toBe(true);
    expect(usersRepository.items).toHaveLength(1);
    const [admin] = usersRepository.items;
    expect(admin).toMatchObject({
      name: 'Administrador',
      email: 'admin@rh.local',
      passwordHash: 'hashed:senha-do-admin',
      isAdmin: true,
      isActive: true,
    });
  });

  it('pode rodar de novo sem duplicar nem trocar a senha', async () => {
    await sut.execute(ADMIN);
    const [admin] = usersRepository.items;
    admin.changePasswordHash('hashed:senha-trocada-pelo-admin');

    const result = await sut.execute(ADMIN);

    expect(result.isRight()).toBe(true);
    expect(result.isRight() && result.value.created).toBe(false);
    expect(usersRepository.items).toHaveLength(1);
    expect(usersRepository.items[0].passwordHash).toBe(
      'hashed:senha-trocada-pelo-admin',
    );
  });

  it('falha se o e-mail é de um usuário que não é admin, sem promovê-lo', async () => {
    await usersRepository.create(
      User.create({ name: 'Maria', email: 'admin@rh.local' }),
    );

    const result = await sut.execute(ADMIN);

    expect(result.isLeft()).toBe(true);
    expect(result.value).toBeInstanceOf(AdminEmailInUseError);
    expect(usersRepository.items).toHaveLength(1);
    expect(usersRepository.items[0].isAdmin).toBe(false);
  });
});
