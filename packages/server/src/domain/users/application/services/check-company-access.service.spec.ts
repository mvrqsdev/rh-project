import { NotAllowedError } from '../../../../core/errors/errors/not-allowed-error';
import { makeCompany } from '../../../../../test/factories/make-company';
import { makeUser } from '../../../../../test/factories/make-user';
import { InMemoryCompaniesRepository } from '../../../../../test/repositories/in-memory-companies-repository';
import { UserCompanyList } from '../../enterprise/entities/user-company-list';
import { CheckCompanyAccessService } from './check-company-access.service';

describe('CheckCompanyAccessService', () => {
  let companies: InMemoryCompaniesRepository;
  let sut: CheckCompanyAccessService;

  beforeEach(() => {
    companies = new InMemoryCompaniesRepository();
    sut = new CheckCompanyAccessService(companies);
  });

  it('libera a empresa vinculada e ativa (id em qualquer caixa)', async () => {
    const company = makeCompany();
    await companies.create(company);
    const user = makeUser({ companies: new UserCompanyList([company.id]) });

    const result = await sut.execute({
      user,
      companyId: company.id.toString().toUpperCase(),
    });

    expect(result.isRight() && result.value.company).toBe(company);
  });

  it('recusa empresa não vinculada, mesmo para administrador', async () => {
    const company = makeCompany();
    await companies.create(company);
    const admin = makeUser({ isAdmin: true });

    const result = await sut.execute({
      user: admin,
      companyId: company.id.toString(),
    });

    expect(result.value).toBeInstanceOf(NotAllowedError);
  });

  it('recusa empresa desativada', async () => {
    const company = makeCompany({ isActive: false });
    await companies.create(company);
    const user = makeUser({ companies: new UserCompanyList([company.id]) });

    const result = await sut.execute({
      user,
      companyId: company.id.toString(),
    });

    expect(result.isLeft()).toBe(true);
    expect(result.value).toBeInstanceOf(NotAllowedError);
  });

  it('recusa um valor qualquer sem ir ao banco', async () => {
    const findById = jest.spyOn(companies, 'findById');
    const user = makeUser();

    const result = await sut.execute({ user, companyId: 'qualquer-coisa' });

    expect(result.value).toBeInstanceOf(NotAllowedError);
    expect(findById).not.toHaveBeenCalled();
  });
});
