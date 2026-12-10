import { makeCompany } from '../../../../../test/factories/make-company';
import { InMemoryCompaniesRepository } from '../../../../../test/repositories/in-memory-companies-repository';
import {
  ListCompaniesService,
  MAX_COMPANIES_PAGE,
  MAX_COMPANIES_PER_PAGE,
} from './list-companies.service';

describe('ListCompaniesService', () => {
  let repository: InMemoryCompaniesRepository;
  let sut: ListCompaniesService;

  beforeEach(async () => {
    repository = new InMemoryCompaniesRepository();
    sut = new ListCompaniesService(repository);
    for (const name of ['Charlie', 'alfa', 'Árvore', 'Bravo']) {
      await repository.create(makeCompany({ name }));
    }
    await repository.create(makeCompany({ name: 'Delta', isActive: false }));
  });

  function names(result: Awaited<ReturnType<ListCompaniesService['execute']>>) {
    return result.value.companies.map((company) => company.name);
  }

  it('lista em ordem alfabética, 20 por página por padrão', async () => {
    const result = await sut.execute({});

    expect(names(result)).toEqual([
      'alfa',
      'Árvore',
      'Bravo',
      'Charlie',
      'Delta',
    ]);
    expect(result.value).toMatchObject({ total: 5, page: 1, perPage: 20 });
  });

  it('pagina', async () => {
    const result = await sut.execute({ page: 2, perPage: 2 });

    expect(names(result)).toEqual(['Bravo', 'Charlie']);
    expect(result.value.total).toBe(5);
  });

  it('filtra por parte do nome, sem diferenciar maiúsculas, e por status', async () => {
    expect(names(await sut.execute({ name: ' A ' }))).toEqual([
      'alfa',
      'Bravo',
      'Charlie',
      'Delta',
    ]);
    expect(names(await sut.execute({ isActive: false }))).toEqual(['Delta']);
  });

  it('corrige página e tamanho fora do intervalo', async () => {
    const result = await sut.execute({ page: 0, perPage: 10_000 });

    expect(result.value).toMatchObject({
      page: 1,
      perPage: MAX_COMPANIES_PER_PAGE,
    });
    expect((await sut.execute({ perPage: 0 })).value.perPage).toBe(1);
  });

  it('limita a página a MAX_COMPANIES_PAGE (devolve lista vazia, sem erro)', async () => {
    const result = await sut.execute({ page: 1e300 });

    expect(result.value.page).toBe(MAX_COMPANIES_PAGE);
    expect(result.value.companies).toEqual([]);
  });
});
