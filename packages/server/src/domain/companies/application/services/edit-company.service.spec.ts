import { ResourceNotFoundError } from '../../../../core/errors/errors/resource-not-found-error';
import { makeCnpj } from '../../../../../test/factories/make-cnpj';
import { makeCompany } from '../../../../../test/factories/make-company';
import { InMemoryCompaniesRepository } from '../../../../../test/repositories/in-memory-companies-repository';
import { InvalidCnpjError } from '../../enterprise/errors/invalid-cnpj-error';
import { EditCompanyService } from './edit-company.service';
import { CompanyAlreadyExistsError } from './errors/company-already-exists-error';
import { InvalidCompanyNameError } from './errors/invalid-company-name-error';

describe('EditCompanyService', () => {
  let repository: InMemoryCompaniesRepository;
  let sut: EditCompanyService;

  beforeEach(() => {
    repository = new InMemoryCompaniesRepository();
    sut = new EditCompanyService(repository);
  });

  it('troca nome e CNPJ', async () => {
    const company = makeCompany();
    await repository.create(company);
    const cnpj = makeCnpj();

    const result = await sut.execute({
      companyId: company.id.toString(),
      name: 'Novo Nome',
      cnpj,
    });

    expect(result.isRight()).toBe(true);
    const saved = await repository.findById(company.id.toString());
    expect(saved?.name).toBe('Novo Nome');
    expect(saved?.cnpj.value).toBe(cnpj);
    expect(saved?.updatedAt).toBeInstanceOf(Date);
  });

  it('aceita o próprio CNPJ de volta (só o nome mudou)', async () => {
    const company = makeCompany();
    await repository.create(company);

    const result = await sut.execute({
      companyId: company.id.toString(),
      name: 'Novo Nome',
      cnpj: company.cnpj.formatted,
    });

    expect(result.isRight()).toBe(true);
  });

  it('recusa o CNPJ de outra empresa', async () => {
    const company = makeCompany();
    const other = makeCompany();
    await repository.create(company);
    await repository.create(other);

    const result = await sut.execute({
      companyId: company.id.toString(),
      name: company.name,
      cnpj: other.cnpj.value,
    });

    expect(result.value).toBeInstanceOf(CompanyAlreadyExistsError);
    expect(
      (await repository.findById(company.id.toString()))?.cnpj.equals(
        company.cnpj,
      ),
    ).toBe(true);
  });

  it('recusa CNPJ inválido', async () => {
    const company = makeCompany();
    await repository.create(company);

    const result = await sut.execute({
      companyId: company.id.toString(),
      name: company.name,
      cnpj: '123',
    });

    expect(result.value).toBeInstanceOf(InvalidCnpjError);
  });

  it('responde não encontrada para um id desconhecido', async () => {
    const result = await sut.execute({
      companyId: 'nao-existe',
      name: 'X',
      cnpj: makeCnpj(),
    });

    expect(result.value).toBeInstanceOf(ResourceNotFoundError);
  });

  it('recusa nome vazio', async () => {
    const company = makeCompany();
    await repository.create(company);

    const result = await sut.execute({
      companyId: company.id.toString(),
      name: '  ',
      cnpj: company.cnpj.value,
    });

    expect(result.value).toBeInstanceOf(InvalidCompanyNameError);
    expect((await repository.findById(company.id.toString()))?.name).toBe(
      'Acme Ltda',
    );
  });

  it('devolve CompanyAlreadyExistsError quando o banco recusa o CNPJ no save (corrida)', async () => {
    const company = makeCompany();
    await repository.create(company);
    jest
      .spyOn(repository, 'save')
      .mockRejectedValueOnce(new CompanyAlreadyExistsError('x'));

    const result = await sut.execute({
      companyId: company.id.toString(),
      name: company.name,
      cnpj: makeCnpj(),
    });

    expect(result.value).toBeInstanceOf(CompanyAlreadyExistsError);
  });
});
