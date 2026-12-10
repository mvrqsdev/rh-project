import { ResourceNotFoundError } from '../../../../core/errors/errors/resource-not-found-error';
import { makeCompany } from '../../../../../test/factories/make-company';
import { InMemoryCompaniesRepository } from '../../../../../test/repositories/in-memory-companies-repository';
import { ChangeCompanyStatusService } from './change-company-status.service';

describe('ChangeCompanyStatusService', () => {
  let repository: InMemoryCompaniesRepository;
  let sut: ChangeCompanyStatusService;

  beforeEach(() => {
    repository = new InMemoryCompaniesRepository();
    sut = new ChangeCompanyStatusService(repository);
  });

  it('desativa e ativa de novo', async () => {
    const company = makeCompany();
    await repository.create(company);
    const companyId = company.id.toString();

    await sut.execute({ companyId, isActive: false });
    expect((await repository.findById(companyId))?.isActive).toBe(false);

    await sut.execute({ companyId, isActive: true });
    expect((await repository.findById(companyId))?.isActive).toBe(true);
  });

  it('não grava nada quando o status já é o pedido', async () => {
    const company = makeCompany();
    await repository.create(company);
    const save = jest.spyOn(repository, 'save');

    const result = await sut.execute({
      companyId: company.id.toString(),
      isActive: true,
    });

    expect(result.isRight()).toBe(true);
    expect(save).not.toHaveBeenCalled();
  });

  it('responde não encontrada para um id desconhecido', async () => {
    const result = await sut.execute({ companyId: 'x', isActive: false });

    expect(result.value).toBeInstanceOf(ResourceNotFoundError);
  });
});
