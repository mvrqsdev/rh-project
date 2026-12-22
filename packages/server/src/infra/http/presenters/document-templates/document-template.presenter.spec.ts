import { documentTemplateSchema } from '@rh/contracts';
import { UniqueEntityID } from '../../../../core/entities/unique-entity-id';
import { makeDocumentTemplate } from '../../../../../test/factories/make-document-template';
import { DocumentTemplatePresenter } from './document-template.presenter';

describe('DocumentTemplatePresenter', () => {
  it('apresenta um template global no formato do contrato', () => {
    const template = makeDocumentTemplate({
      documents: [
        { label: 'RG', key: 'rg', instruction: 'Frente e verso.', maxFiles: 2 },
        { label: 'CPF', key: 'cpf' },
      ],
    });

    const http = DocumentTemplatePresenter.toHTTP(template);

    expect(documentTemplateSchema.parse(http)).toEqual(http);
    expect(http).toMatchObject({
      id: template.id.toString(),
      name: 'Documentação Básica',
      scope: 'global',
      documents: [
        {
          id: template.documents[0].id.toString(),
          label: 'RG',
          key: 'rg',
          instruction: 'Frente e verso.',
          maxFiles: 2,
        },
        { label: 'CPF', key: 'cpf', instruction: null, maxFiles: 1 },
      ],
      updatedAt: null,
    });
  });

  it('template de empresa tem escopo company', () => {
    const template = makeDocumentTemplate({ companyId: new UniqueEntityID() });

    expect(DocumentTemplatePresenter.toHTTP(template).scope).toBe('company');
  });
});
