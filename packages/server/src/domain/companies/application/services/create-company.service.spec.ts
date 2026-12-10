import { makeCnpj } from '../../../../../test/factories/make-cnpj';
import { makeCompany } from '../../../../../test/factories/make-company';
import { InMemoryCompaniesRepository } from '../../../../../test/repositories/in-memory-companies-repository';
import { Cnpj } from '../../enterprise/entities/value-objects/cnpj';
import { InvalidCnpjError } from '../../enterprise/errors/invalid-cnpj-error';
import { CreateCompanyService } from './create-company.service';
import { CompanyAlreadyExistsError } from './errors/company-already-exists-error';
import { InvalidCompanyNameError } from './errors/invalid-company-name-error';

describe('CreateCompanyService', () => {
  let repository: InMemoryCompaniesRepository;
  let sut: CreateCompanyService;

  beforeEach(() => {
    repository = new InMemoryCompaniesRepository();
    sut = new CreateCompanyService(repository);
  });

  it('cria a empresa ativa, sem logo, com o CNPJ sem pontuação', async () => {
    const result = await sut.execute({
      name: 'Mérya Ltda',
      cnpj: '11.222.333/0001-81',
    });

    expect(result.isRight()).toBe(true);
    expect(repository.items).toHaveLength(1);
    expect(repository.items[0]).toMatchObject({
      name: 'Mérya Ltda',
      isActive: true,
      logoKey: null,
    });
    expect(repository.items[0].cnpj.value).toBe('11222333000181');
  });

  it('recusa CNPJ inválido', async () => {
    const result = await sut.execute({ name: 'Acme', cnpj: '11222333000182' });

    expect(result.value).toBeInstanceOf(InvalidCnpjError);
    expect(repository.items).toHaveLength(0);
  });

  it('recusa CNPJ já cadastrado, mesmo escrito de outro jeito', async () => {
    const cnpj = makeCnpj();
    await repository.create(makeCompany({ cnpj: Cnpj.fromTrusted(cnpj) }));
    const formatted = `${cnpj.slice(0, 2)}.${cnpj.slice(2, 5)}.${cnpj.slice(5, 8)}/${cnpj.slice(8, 12)}-${cnpj.slice(12)}`;

    const result = await sut.execute({ name: 'Outra', cnpj: formatted });

    expect(result.value).toBeInstanceOf(CompanyAlreadyExistsError);
    expect(repository.items).toHaveLength(1);
  });

  it.each(['', '   ', 'x'.repeat(201)])(
    'recusa nome vazio ou longo demais (%#)',
    async (name) => {
      const result = await sut.execute({ name, cnpj: makeCnpj() });

      expect(result.value).toBeInstanceOf(InvalidCompanyNameError);
      expect(repository.items).toHaveLength(0);
    },
  );

  it('devolve CompanyAlreadyExistsError quando outro cadastro ganha a corrida pelo CNPJ', async () => {
    // A busca não acha ninguém, mas o banco recusa no create (índice único).
    jest
      .spyOn(repository, 'create')
      .mockRejectedValueOnce(
        new CompanyAlreadyExistsError('11.222.333/0001-81'),
      );

    const result = await sut.execute({ name: 'Acme', cnpj: '11222333000181' });

    expect(result.value).toBeInstanceOf(CompanyAlreadyExistsError);
  });
});
