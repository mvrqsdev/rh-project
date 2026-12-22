import { UniqueEntityID } from '../../../../core/entities/unique-entity-id';
import { makeDocumentTemplate } from '../../../../../test/factories/make-document-template';
import { InMemoryDocumentTemplatesRepository } from '../../../../../test/repositories/in-memory-document-templates-repository';
import { InvalidDocumentKeyError } from '../../../shared/enterprise/errors/invalid-document-key-error';
import { InvalidDocumentTemplateError } from '../../enterprise/errors/invalid-document-template-error';
import { CreateDocumentTemplateService } from './create-document-template.service';
import { DocumentTemplateAlreadyExistsError } from './errors/document-template-already-exists-error';

const documents = [{ label: 'RG', key: 'rg' }];

describe('CreateDocumentTemplateService', () => {
  let repository: InMemoryDocumentTemplatesRepository;
  let sut: CreateDocumentTemplateService;
  const companyId = new UniqueEntityID().toString();

  beforeEach(() => {
    repository = new InMemoryDocumentTemplatesRepository();
    sut = new CreateDocumentTemplateService(repository);
  });

  it('cria um template da empresa', async () => {
    const result = await sut.execute({
      companyId,
      name: 'Documentação Médica',
      documents,
    });

    expect(result.isRight()).toBe(true);
    expect(repository.items).toHaveLength(1);
    expect(repository.items[0].belongsTo(companyId)).toBe(true);
    expect(repository.items[0].documents.map((item) => item.key.value)).toEqual(
      ['rg'],
    );
  });

  it('sem empresa, cria um global', async () => {
    const result = await sut.execute({
      companyId: null,
      name: 'Documentação Básica',
      documents,
    });

    expect(result.isRight()).toBe(true);
    expect(repository.items[0].isGlobal).toBe(true);
  });

  it('recusa nome repetido no mesmo escopo, sem diferenciar maiúsculas', async () => {
    await repository.create(
      makeDocumentTemplate({
        companyId: new UniqueEntityID(companyId),
        name: 'Documentação Médica',
      }),
    );

    const result = await sut.execute({
      companyId,
      name: ' documentação  MÉDICA ',
      documents,
    });

    expect(result.isLeft()).toBe(true);
    expect(result.value).toBeInstanceOf(DocumentTemplateAlreadyExistsError);
    expect(repository.items).toHaveLength(1);
  });

  it('aceita o mesmo nome em outro escopo', async () => {
    await repository.create(makeDocumentTemplate({ name: 'Básica' }));
    await repository.create(
      makeDocumentTemplate({
        companyId: new UniqueEntityID(),
        name: 'Básica',
      }),
    );

    const result = await sut.execute({ companyId, name: 'Básica', documents });

    expect(result.isRight()).toBe(true);
  });

  it('nome repetido numa corrida (o repositório recusa): devolve o erro', async () => {
    jest
      .spyOn(repository, 'create')
      .mockRejectedValueOnce(new DocumentTemplateAlreadyExistsError('Básica'));

    const result = await sut.execute({ companyId, name: 'Básica', documents });

    expect(result.value).toBeInstanceOf(DocumentTemplateAlreadyExistsError);
  });

  it('recusa o que o agregado recusa', async () => {
    const empty = await sut.execute({
      companyId,
      name: 'Básica',
      documents: [],
    });
    const badKey = await sut.execute({
      companyId,
      name: 'Básica',
      documents: [{ label: 'RG', key: 'R G' }],
    });

    expect(empty.value).toBeInstanceOf(InvalidDocumentTemplateError);
    expect(badKey.value).toBeInstanceOf(InvalidDocumentKeyError);
    expect(repository.items).toHaveLength(0);
  });
});
