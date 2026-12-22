import { UniqueEntityID } from '../../../../core/entities/unique-entity-id';
import { NotAllowedError } from '../../../../core/errors/errors/not-allowed-error';
import { ResourceNotFoundError } from '../../../../core/errors/errors/resource-not-found-error';
import { makeDocumentTemplate } from '../../../../../test/factories/make-document-template';
import { InMemoryDocumentTemplatesRepository } from '../../../../../test/repositories/in-memory-document-templates-repository';
import type { DocumentTemplate } from '../../enterprise/entities/document-template';
import { InvalidDocumentTemplateError } from '../../enterprise/errors/invalid-document-template-error';
import { EditDocumentTemplateService } from './edit-document-template.service';
import { DocumentTemplateAlreadyExistsError } from './errors/document-template-already-exists-error';

describe('EditDocumentTemplateService', () => {
  let repository: InMemoryDocumentTemplatesRepository;
  let sut: EditDocumentTemplateService;
  const companyId = new UniqueEntityID();

  beforeEach(() => {
    repository = new InMemoryDocumentTemplatesRepository();
    sut = new EditDocumentTemplateService(repository);
  });

  async function given(
    override: Parameters<typeof makeDocumentTemplate>[0] = {},
  ): Promise<DocumentTemplate> {
    const template = makeDocumentTemplate(override);
    await repository.create(template);
    return template;
  }

  function keepDocuments(template: DocumentTemplate) {
    return template.documents.map((item) => ({
      id: item.id.toString(),
      label: item.label,
      key: item.key.value,
    }));
  }

  it('edita um template da empresa', async () => {
    const template = await given({ companyId });
    const [rg] = template.documents;

    const result = await sut.execute({
      companyId: companyId.toString(),
      templateId: template.id.toString(),
      name: 'Admissão',
      documents: [
        { label: 'CNH', key: 'cnh' },
        { id: rg.id.toString(), label: 'RG', key: 'rg', maxFiles: 2 },
      ],
    });

    expect(result.isRight()).toBe(true);
    expect(template.name).toBe('Admissão');
    expect(
      template.documents.map((item) => [item.key.value, item.maxFiles]),
    ).toEqual([
      ['cnh', 1],
      ['rg', 2],
    ]);
    // O save fez o commit: a diferença já foi gravada.
    expect(template.items.getNewItems()).toEqual([]);
    expect(template.items.getRemovedItems()).toEqual([]);
  });

  it('a TI (sem empresa) edita um global', async () => {
    const template = await given();

    const result = await sut.execute({
      companyId: null,
      templateId: template.id.toString(),
      name: 'Básica v2',
      documents: keepDocuments(template),
    });

    expect(result.isRight()).toBe(true);
    expect(template.name).toBe('Básica v2');
  });

  it('na empresa, um global é só leitura (403)', async () => {
    const template = await given();

    const result = await sut.execute({
      companyId: companyId.toString(),
      templateId: template.id.toString(),
      name: 'Minha Básica',
      documents: keepDocuments(template),
    });

    expect(result.value).toBeInstanceOf(NotAllowedError);
    expect(template.name).toBe('Documentação Básica');
  });

  it.each([
    ['de outra empresa', () => ({ companyId: new UniqueEntityID() })],
    ['da empresa, pela rota da TI', () => ({ companyId })],
  ])('template %s: 404', async (_, override) => {
    const template = await given(override());
    const scope = override().companyId.equals(companyId)
      ? null
      : companyId.toString();

    const result = await sut.execute({
      companyId: scope,
      templateId: template.id.toString(),
      name: 'Outro',
      documents: keepDocuments(template),
    });

    expect(result.value).toBeInstanceOf(ResourceNotFoundError);
  });

  it('template que não existe: 404', async () => {
    const result = await sut.execute({
      companyId: null,
      templateId: new UniqueEntityID().toString(),
      name: 'Outro',
      documents: [{ label: 'RG', key: 'rg' }],
    });

    expect(result.value).toBeInstanceOf(ResourceNotFoundError);
  });

  it('recusa o nome de outro template do escopo', async () => {
    await given({ companyId, name: 'Médica' });
    const template = await given({ companyId, name: 'Básica' });

    const result = await sut.execute({
      companyId: companyId.toString(),
      templateId: template.id.toString(),
      name: 'MÉDICA',
      documents: keepDocuments(template),
    });

    expect(result.value).toBeInstanceOf(DocumentTemplateAlreadyExistsError);
  });

  it('aceita o próprio nome com outra grafia', async () => {
    const template = await given({ companyId, name: 'Básica' });

    const result = await sut.execute({
      companyId: companyId.toString(),
      templateId: template.id.toString(),
      name: 'BÁSICA',
      documents: keepDocuments(template),
    });

    expect(result.isRight()).toBe(true);
    expect(template.name).toBe('BÁSICA');
  });

  it('recusa o que o agregado recusa, sem salvar', async () => {
    const template = await given({ companyId });
    const save = jest.spyOn(repository, 'save');

    const result = await sut.execute({
      companyId: companyId.toString(),
      templateId: template.id.toString(),
      name: 'Básica',
      documents: [],
    });

    expect(result.value).toBeInstanceOf(InvalidDocumentTemplateError);
    expect(save).not.toHaveBeenCalled();
  });

  it('nome repetido numa corrida (o repositório recusa): devolve o erro', async () => {
    const template = await given({ companyId });
    jest
      .spyOn(repository, 'save')
      .mockRejectedValueOnce(new DocumentTemplateAlreadyExistsError('X'));

    const result = await sut.execute({
      companyId: companyId.toString(),
      templateId: template.id.toString(),
      name: 'X',
      documents: keepDocuments(template),
    });

    expect(result.value).toBeInstanceOf(DocumentTemplateAlreadyExistsError);
  });
});
