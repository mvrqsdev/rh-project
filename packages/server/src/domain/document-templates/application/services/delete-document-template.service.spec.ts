import { UniqueEntityID } from '../../../../core/entities/unique-entity-id';
import { NotAllowedError } from '../../../../core/errors/errors/not-allowed-error';
import { ResourceNotFoundError } from '../../../../core/errors/errors/resource-not-found-error';
import { makeDocumentTemplate } from '../../../../../test/factories/make-document-template';
import { InMemoryDocumentTemplatesRepository } from '../../../../../test/repositories/in-memory-document-templates-repository';
import { DeleteDocumentTemplateService } from './delete-document-template.service';

describe('DeleteDocumentTemplateService', () => {
  let repository: InMemoryDocumentTemplatesRepository;
  let sut: DeleteDocumentTemplateService;
  const companyId = new UniqueEntityID();

  beforeEach(() => {
    repository = new InMemoryDocumentTemplatesRepository();
    sut = new DeleteDocumentTemplateService(repository);
  });

  it('exclui um template da empresa', async () => {
    const template = makeDocumentTemplate({ companyId });
    await repository.create(template);

    const result = await sut.execute({
      companyId: companyId.toString(),
      templateId: template.id.toString(),
    });

    expect(result.isRight()).toBe(true);
    expect(repository.items).toEqual([]);
  });

  it('a TI exclui um global', async () => {
    const template = makeDocumentTemplate();
    await repository.create(template);

    const result = await sut.execute({
      companyId: null,
      templateId: template.id.toString(),
    });

    expect(result.isRight()).toBe(true);
    expect(repository.items).toEqual([]);
  });

  it('na empresa, não exclui um global (403)', async () => {
    const template = makeDocumentTemplate();
    await repository.create(template);

    const result = await sut.execute({
      companyId: companyId.toString(),
      templateId: template.id.toString(),
    });

    expect(result.value).toBeInstanceOf(NotAllowedError);
    expect(repository.items).toHaveLength(1);
  });

  it('template de outra empresa: 404, e continua lá', async () => {
    const template = makeDocumentTemplate({ companyId: new UniqueEntityID() });
    await repository.create(template);

    const result = await sut.execute({
      companyId: companyId.toString(),
      templateId: template.id.toString(),
    });

    expect(result.value).toBeInstanceOf(ResourceNotFoundError);
    expect(repository.items).toHaveLength(1);
  });
});
