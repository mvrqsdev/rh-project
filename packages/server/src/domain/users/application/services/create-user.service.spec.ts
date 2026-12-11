import { FakeTokenGenerator } from '../../../../../test/cryptography/fake-token-generator';
import { makeCompany } from '../../../../../test/factories/make-company';
import { makeUser } from '../../../../../test/factories/make-user';
import { InMemoryCompaniesRepository } from '../../../../../test/repositories/in-memory-companies-repository';
import { InMemoryUsersRepository } from '../../../../../test/repositories/in-memory-users-repository';
import { USER_CREATED } from '../../enterprise/events/first-access-issued';
import { CreateUserService } from './create-user.service';
import { InvalidUserCompaniesError } from './errors/invalid-user-companies-error';
import { InvalidUserNameError } from './errors/invalid-user-name-error';
import { UserAlreadyExistsError } from './errors/user-already-exists-error';

describe('CreateUserService', () => {
  const now = new Date('2026-12-10T12:00:00.000Z');
  let users: InMemoryUsersRepository;
  let companies: InMemoryCompaniesRepository;
  let sut: CreateUserService;

  beforeEach(() => {
    users = new InMemoryUsersRepository();
    companies = new InMemoryCompaniesRepository();
    sut = new CreateUserService(
      users,
      companies,
      new FakeTokenGenerator(),
      () => now,
    );
  });

  it('cadastra pendente, com as empresas, e grava no outbox o e-mail de primeiro acesso (48h)', async () => {
    const company = makeCompany();
    await companies.create(company);

    const result = await sut.execute({
      name: 'Maria',
      email: ' Maria@Exemplo.com ',
      isAdmin: true,
      companyIds: [company.id.toString(), company.id.toString()],
    });

    expect(result.isRight()).toBe(true);
    const [user] = users.items;
    expect(user.status).toBe('PENDING_FIRST_ACCESS');
    expect(user.email).toBe('maria@exemplo.com');
    expect(user.isAdmin).toBe(true);
    expect(user.passwordHash).toBeNull();
    expect(user.companyIds.map(String)).toEqual([company.id.toString()]);
    expect(user.firstAccessToken).toEqual({
      hash: 'hash:token-1',
      expiresAt: new Date('2026-12-12T12:00:00.000Z'),
    });
    expect(users.outbox.messages).toEqual([
      {
        topic: USER_CREATED,
        key: user.id.toString(),
        payload: {
          userId: user.id.toString(),
          email: 'maria@exemplo.com',
          token: 'token-1',
          expiresAt: '2026-12-12T12:00:00.000Z',
        },
      },
    ]);
  });

  it('aceita o id da empresa em maiúsculas', async () => {
    const company = makeCompany();
    await companies.create(company);

    const result = await sut.execute({
      name: 'Maria',
      email: 'maria@exemplo.com',
      isAdmin: false,
      companyIds: [company.id.toString().toUpperCase()],
    });

    expect(result.isRight()).toBe(true);
    expect(users.items[0].companyIds.map(String)).toEqual([
      company.id.toString(),
    ]);
  });

  it('cadastra sem empresas', async () => {
    const result = await sut.execute({
      name: 'Maria',
      email: 'maria@exemplo.com',
      isAdmin: false,
      companyIds: [],
    });

    expect(result.isRight()).toBe(true);
  });

  it('recusa e-mail de outro usuário, sem diferenciar maiúsculas', async () => {
    await users.create(makeUser({ email: 'maria@exemplo.com' }));

    const result = await sut.execute({
      name: 'Maria',
      email: 'MARIA@exemplo.com',
      isAdmin: false,
      companyIds: [],
    });

    expect(result.value).toBeInstanceOf(UserAlreadyExistsError);
    expect(users.outbox.messages).toEqual([]);
  });

  it('recusa empresa que não existe ou está desativada', async () => {
    const inactive = makeCompany({ isActive: false });
    await companies.create(inactive);

    for (const companyId of [inactive.id.toString(), 'nao-existe']) {
      const result = await sut.execute({
        name: 'Maria',
        email: 'maria@exemplo.com',
        isAdmin: false,
        companyIds: [companyId],
      });

      expect(result.value).toBeInstanceOf(InvalidUserCompaniesError);
    }
    expect(users.items).toEqual([]);
  });

  it('recusa nome vazio', async () => {
    const result = await sut.execute({
      name: '   ',
      email: 'maria@exemplo.com',
      isAdmin: false,
      companyIds: [],
    });

    expect(result.value).toBeInstanceOf(InvalidUserNameError);
  });

  it('e-mail que outro cadastro pegou na corrida vira o erro de domínio', async () => {
    jest
      .spyOn(users, 'create')
      .mockRejectedValueOnce(new UserAlreadyExistsError('maria@exemplo.com'));

    const result = await sut.execute({
      name: 'Maria',
      email: 'maria@exemplo.com',
      isAdmin: false,
      companyIds: [],
    });

    expect(result.value).toBeInstanceOf(UserAlreadyExistsError);
  });
});
