import { UniqueEntityID } from '../../../../core/entities/unique-entity-id';
import { makeDocumentTemplate } from '../../../../../test/factories/make-document-template';
import { InMemoryDocumentTemplatesRepository } from '../../../../../test/repositories/in-memory-document-templates-repository';
import {
  ListDocumentTemplatesService,
  MAX_TEMPLATES_PAGE,
  MAX_TEMPLATES_PER_PAGE,
} from './list-document-templates.service';

describe('ListDocumentTemplatesService', () => {
  let repository: InMemoryDocumentTemplatesRepository;
  let sut: ListDocumentTemplatesService;
  const companyId = new UniqueEntityID();

  beforeEach(async () => {
    repository = new InMemoryDocumentTemplatesRepository();
    sut = new ListDocumentTemplatesService(repository);
    await repository.create(makeDocumentTemplate({ name: 'Global Básica' }));
    await repository.create(
      makeDocumentTemplate({ companyId, name: 'Admissão Médica' }),
    );
    await repository.create(
      makeDocumentTemplate({ companyId: new UniqueEntityID(), name: 'Alheia' }),
    );
  });

  async function names(...args: Parameters<typeof sut.execute>) {
    const result = await sut.execute(...args);
    return result.value.templates.map((template) => template.name);
  }

  it('na empresa, lista os globais e os dela, pelo nome', async () => {
    expect(await names({ companyId: companyId.toString() })).toEqual([
      'Admissão Médica',
      'Global Básica',
    ]);
  });

  it('na TI, lista só os globais', async () => {
    expect(await names({ companyId: null })).toEqual(['Global Básica']);
  });

  it('filtra por parte do nome, sem diferenciar maiúsculas', async () => {
    expect(
      await names({ companyId: companyId.toString(), name: ' MÉDICA ' }),
    ).toEqual(['Admissão Médica']);
  });

  it('pagina e devolve o total', async () => {
    const result = await sut.execute({
      companyId: companyId.toString(),
      page: 2,
      perPage: 1,
    });

    expect(result.value.templates.map((template) => template.name)).toEqual([
      'Global Básica',
    ]);
    expect(result.value.total).toBe(2);
  });

  it.each([
    [{ page: 0, perPage: 0 }, 1, 1],
    [{ page: 1.5, perPage: 2.5 }, 1, 20],
    [
      { page: MAX_TEMPLATES_PAGE + 1, perPage: MAX_TEMPLATES_PER_PAGE + 1 },
      MAX_TEMPLATES_PAGE,
      MAX_TEMPLATES_PER_PAGE,
    ],
  ])(
    'ajusta página e tamanho fora dos limites: %j',
    async (query, page, perPage) => {
      const result = await sut.execute({ companyId: null, ...query });

      expect(result.value.page).toBe(page);
      expect(result.value.perPage).toBe(perPage);
    },
  );
});
