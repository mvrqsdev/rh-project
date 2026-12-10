import { ResourceNotFoundError } from '../../../../core/errors/errors/resource-not-found-error';
import { makeCompany } from '../../../../../test/factories/make-company';
import { InMemoryCompaniesRepository } from '../../../../../test/repositories/in-memory-companies-repository';
import { GetCompanyService } from './get-company.service';

describe('GetCompanyService', () => {
  it('devolve a empresa pelo id, ou não encontrada', async () => {
    const repository = new InMemoryCompaniesRepository();
    const sut = new GetCompanyService(repository);
    const company = makeCompany();
    await repository.create(company);

    const found = await sut.execute({ companyId: company.id.toString() });
    const missing = await sut.execute({ companyId: 'x' });

    expect(found.isRight() && found.value.company).toBe(company);
    expect(missing.value).toBeInstanceOf(ResourceNotFoundError);
  });
});
