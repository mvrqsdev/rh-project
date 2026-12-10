import { NotAllowedError } from '../../../../core/errors/errors/not-allowed-error';
import { ResourceNotFoundError } from '../../../../core/errors/errors/resource-not-found-error';
import { FakeTokenGenerator } from '../../../../../test/cryptography/fake-token-generator';
import { makeCompany } from '../../../../../test/factories/make-company';
import { makeUser } from '../../../../../test/factories/make-user';
import { InMemoryCompaniesRepository } from '../../../../../test/repositories/in-memory-companies-repository';
import { InMemoryUsersRepository } from '../../../../../test/repositories/in-memory-users-repository';
import { User } from '../../enterprise/entities/user';
import { FIRST_ACCESS_RESENT } from '../../enterprise/events/first-access-issued';
import { EditUserService, type EditUserRequest } from './edit-user.service';
import { InvalidUserCompaniesError } from './errors/invalid-user-companies-error';
import { UserAlreadyExistsError } from './errors/user-already-exists-error';

describe('EditUserService', () => {
  const now = new Date('2026-12-10T12:00:00.000Z');
  let users: InMemoryUsersRepository;
  let companies: InMemoryCompaniesRepository;
  let sut: EditUserService;
  const actorId = 'admin-id';

  beforeEach(() => {
    users = new InMemoryUsersRepository();
    companies = new InMemoryCompaniesRepository();
    sut = new EditUserService(
      users,
      companies,
      new FakeTokenGenerator(),
      () => now,
    );
  });

  function request(user: User, changes: Partial<EditUserRequest> = {}) {
    return {
      actorId,
      userId: user.id.toString(),
      name: user.name,
      email: user.email,
      isAdmin: user.isAdmin,
      companyIds: user.companyIds.map(String),
      ...changes,
    };
  }

  it('edita nome, e-mail, administrador e empresas', async () => {
    const [a, b] = [makeCompany(), makeCompany()];
    await companies.create(a);
    await companies.create(b);
    const user = makeUser();
    user.changeCompanies([a.id]);
    await users.create(user);

    const result = await sut.execute(
      request(user, {
        name: ' Maria Souza ',
        email: 'Nova@Exemplo.com',
        isAdmin: true,
        companyIds: [b.id.toString()],
      }),
    );

    expect(result.isRight()).toBe(true);
    const saved = await users.findById(user.id.toString());
    expect(saved?.name).toBe('Maria Souza');
    expect(saved?.email).toBe('nova@exemplo.com');
    expect(saved?.isAdmin).toBe(true);
    expect(saved?.companyIds.map(String)).toEqual([b.id.toString()]);
    // Quem já fez o primeiro acesso não recebe link.
    expect(users.outbox.messages).toEqual([]);
  });

  it('mantém o vínculo com uma empresa desativada depois, mas não cria um novo', async () => {
    const company = makeCompany();
    await companies.create(company);
    const user = makeUser();
    user.changeCompanies([company.id]);
    await users.create(user);
    company.deactivate();

    const renamed = await sut.execute(request(user, { name: 'Outro nome' }));
    expect(renamed.isRight()).toBe(true);

    const other = makeUser();
    await users.create(other);
    const linked = await sut.execute(
      request(other, { companyIds: [company.id.toString()] }),
    );
    expect(linked.value).toBeInstanceOf(InvalidUserCompaniesError);
  });

  it('trocar o e-mail de quem está pendente manda um link novo para o endereço novo', async () => {
    const user = User.invite(
      {
        name: 'Maria',
        email: 'velho@exemplo.com',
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

    await sut.execute(request(user, { email: 'novo@exemplo.com' }));

    expect(user.firstAccessToken?.hash).toBe('hash:token-1');
    expect(users.outbox.messages).toEqual([
      expect.objectContaining({
        topic: FIRST_ACCESS_RESENT,
        payload: expect.objectContaining({
          email: 'novo@exemplo.com',
          token: 'token-1',
        }) as unknown,
      }),
    ]);
  });

  it('recusa e-mail de outro usuário', async () => {
    await users.create(makeUser({ email: 'outra@exemplo.com' }));
    const user = makeUser();
    await users.create(user);

    const result = await sut.execute(
      request(user, { email: 'OUTRA@exemplo.com' }),
    );

    expect(result.value).toBeInstanceOf(UserAlreadyExistsError);
  });

  it('o admin não tira o próprio perfil de administrador', async () => {
    const admin = makeUser({ isAdmin: true });
    await users.create(admin);

    const result = await sut.execute({
      ...request(admin, { isAdmin: false }),
      actorId: admin.id.toString(),
    });

    expect(result.value).toBeInstanceOf(NotAllowedError);
    expect(admin.isAdmin).toBe(true);
  });

  it('o admin não tira o próprio perfil com o id da URL em maiúsculas', async () => {
    const admin = makeUser({ isAdmin: true });
    await users.create(admin);

    const result = await sut.execute({
      ...request(admin, { isAdmin: false }),
      userId: admin.id.toString().toUpperCase(),
      actorId: admin.id.toString(),
    });

    expect(result.value).toBeInstanceOf(NotAllowedError);
  });

  it('o admin edita o próprio nome mantendo o perfil', async () => {
    const admin = makeUser({ isAdmin: true });
    await users.create(admin);

    const result = await sut.execute({
      ...request(admin, { name: 'Novo nome' }),
      actorId: admin.id.toString(),
    });

    expect(result.isRight()).toBe(true);
  });

  it('usuário que não existe: ResourceNotFoundError', async () => {
    const result = await sut.execute(request(makeUser()));

    expect(result.value).toBeInstanceOf(ResourceNotFoundError);
  });
});
