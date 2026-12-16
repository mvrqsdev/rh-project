import { NotAllowedError } from '../../../../core/errors/errors/not-allowed-error';
import { makeCompany } from '../../../../../test/factories/make-company';
import { makeUser } from '../../../../../test/factories/make-user';
import { InMemoryCompaniesRepository } from '../../../../../test/repositories/in-memory-companies-repository';
import { InMemoryUsersRepository } from '../../../../../test/repositories/in-memory-users-repository';
import { UserCompanyList } from '../../enterprise/entities/user-company-list';
import { SwitchActiveCompanyService } from './switch-active-company.service';

describe('SwitchActiveCompanyService', () => {
  let users: InMemoryUsersRepository;
  let companies: InMemoryCompaniesRepository;
  let sut: SwitchActiveCompanyService;

  beforeEach(() => {
    users = new InMemoryUsersRepository();
    companies = new InMemoryCompaniesRepository();
    sut = new SwitchActiveCompanyService(users, companies);
  });

  it('troca para uma empresa vinculada e ativa, que vira a última usada', async () => {
    const [alfa, bravo] = [
      makeCompany({ name: 'Alfa' }),
      makeCompany({ name: 'Bravo' }),
    ];
    await companies.create(alfa);
    await companies.create(bravo);
    const user = makeUser({
      companies: new UserCompanyList([alfa.id, bravo.id]),
      lastCompanyId: alfa.id,
    });
    await users.create(user);
    const updatedAt = user.updatedAt;

    const result = await sut.execute({
      user,
      companyId: bravo.id.toString().toUpperCase(),
    });

    expect(result.isRight()).toBe(true);
    expect(result.isRight() && result.value.company).toBe(bravo);
    expect(result.isRight() && result.value.companies).toEqual([alfa, bravo]);
    expect(users.storedLastCompany(user.id.toString())?.equals(bravo.id)).toBe(
      true,
    );
    // Preferência, não alteração do cadastro.
    expect(user.updatedAt).toBe(updatedAt);
  });

  it('o save de uma edição feita antes da troca não a desfaz', async () => {
    const [alfa, bravo] = [makeCompany(), makeCompany()];
    await companies.create(alfa);
    await companies.create(bravo);
    const user = makeUser({
      companies: new UserCompanyList([alfa.id, bravo.id]),
      lastCompanyId: alfa.id,
    });
    await users.create(user);
    // Um admin abriu o usuário antes da troca (ainda com a Alfa).
    const editing = makeUser(
      {
        email: user.email,
        companies: new UserCompanyList([alfa.id, bravo.id]),
        lastCompanyId: alfa.id,
      },
      user.id,
    );

    await sut.execute({ user, companyId: bravo.id.toString() });
    editing.rename('Maria Souza');
    await users.save(editing);

    expect(users.storedLastCompany(user.id.toString())?.equals(bravo.id)).toBe(
      true,
    );
    expect(users.items[0].lastCompanyId?.equals(bravo.id)).toBe(true);
  });

  it.each([
    ['não vinculada', { linked: false, active: true }],
    ['desativada', { linked: true, active: false }],
  ])('recusa empresa %s', async (_, { linked, active }) => {
    const company = makeCompany({ isActive: active });
    await companies.create(company);
    const user = makeUser({
      companies: new UserCompanyList(linked ? [company.id] : []),
    });
    await users.create(user);

    const result = await sut.execute({
      user,
      companyId: company.id.toString(),
    });

    expect(result.isLeft()).toBe(true);
    expect(result.value).toBeInstanceOf(NotAllowedError);
    expect(users.storedLastCompany(user.id.toString())).toBeNull();
  });

  it('recusa um id que não existe', async () => {
    const user = makeUser();
    await users.create(user);

    const result = await sut.execute({ user, companyId: 'nao-e-uuid' });

    expect(result.value).toBeInstanceOf(NotAllowedError);
  });
});
