import { UniqueEntityID } from '../../../../core/entities/unique-entity-id';
import { ResourceNotFoundError } from '../../../../core/errors/errors/resource-not-found-error';
import { makeDocumentTemplate } from '../../../../../test/factories/make-document-template';
import { InMemoryDocumentTemplatesRepository } from '../../../../../test/repositories/in-memory-document-templates-repository';
import { GetDocumentTemplateService } from './get-document-template.service';

describe('GetDocumentTemplateService', () => {
  let repository: InMemoryDocumentTemplatesRepository;
  let sut: GetDocumentTemplateService;
  const companyId = new UniqueEntityID();
  const global = makeDocumentTemplate({ name: 'Global' });
  const own = makeDocumentTemplate({ companyId, name: 'Própria' });
  const other = makeDocumentTemplate({
    companyId: new UniqueEntityID(),
    name: 'Outra',
  });

  beforeEach(async () => {
    repository = new InMemoryDocumentTemplatesRepository();
    sut = new GetDocumentTemplateService(repository);
    for (const template of [global, own, other]) {
      await repository.create(template);
    }
  });

  async function get(scope: string | null, templateId: string) {
    return sut.execute({ companyId: scope, templateId });
  }

  it('na empresa, vê os dela e os globais', async () => {
    const scope = companyId.toString();

    expect((await get(scope, own.id.toString())).value).toEqual({
      template: own,
    });
    expect((await get(scope, global.id.toString())).value).toEqual({
      template: global,
    });
  });

  it('na empresa, não vê o de outra empresa (404)', async () => {
    const result = await get(companyId.toString(), other.id.toString());

    expect(result.value).toBeInstanceOf(ResourceNotFoundError);
  });

  it('na TI, vê só os globais', async () => {
    expect((await get(null, global.id.toString())).isRight()).toBe(true);
    expect((await get(null, own.id.toString())).value).toBeInstanceOf(
      ResourceNotFoundError,
    );
  });
});
