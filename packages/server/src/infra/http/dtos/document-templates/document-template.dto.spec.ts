import {
  documentTemplateRequestSchema,
  listDocumentTemplatesQuerySchema,
  MAX_DOCUMENT_INSTRUCTION_LENGTH,
  MAX_DOCUMENT_KEY_LENGTH,
  MAX_DOCUMENT_LABEL_LENGTH,
  MAX_DOCUMENT_MAX_FILES,
  MAX_TEMPLATE_DOCUMENTS,
  MAX_TEMPLATE_NAME_LENGTH,
  MAX_TEMPLATES_PAGE,
  MAX_TEMPLATES_PER_PAGE,
} from '@rh/contracts';
import { dtoParityMismatches } from '../../../../../test/contracts/dto-parity';
import { DocumentTemplateDto } from './document-template.dto';
import { ListDocumentTemplatesQueryDto } from './list-document-templates-query.dto';

const ID = '7d444840-9dc0-41e6-8a5c-1b5a6c4a6c2e';
const DOC = { label: 'RG', key: 'rg' };

function body(documents: unknown, name: unknown = 'Documentação Básica') {
  return { name, documents };
}

function many(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    label: `Documento ${index}`,
    key: `doc_${index}`,
  }));
}

describe('DocumentTemplateDto', () => {
  it('concorda com o contrato documentTemplateRequestSchema', async () => {
    const mismatches = await dtoParityMismatches(
      documentTemplateRequestSchema,
      DocumentTemplateDto,
      {
        valid: [
          body([DOC]),
          body([
            {
              id: ID,
              label: 'Diploma de Medicina',
              key: 'diploma_medicina-2',
              instruction: 'Frente e verso.',
              maxFiles: MAX_DOCUMENT_MAX_FILES,
            },
          ]),
          body([{ ...DOC, instruction: null }]),
          body([{ ...DOC, instruction: '' }]),
          body([{ ...DOC, maxFiles: 1 }]),
          body([DOC], ' Básica '),
          body([DOC], 'x'.repeat(MAX_TEMPLATE_NAME_LENGTH)),
          body(many(MAX_TEMPLATE_DOCUMENTS)),
          body([
            {
              label: 'x'.repeat(MAX_DOCUMENT_LABEL_LENGTH),
              key: 'x'.repeat(MAX_DOCUMENT_KEY_LENGTH),
              instruction: 'x'.repeat(MAX_DOCUMENT_INSTRUCTION_LENGTH),
            },
          ]),
          // Campos fora do contrato são descartados.
          body([{ ...DOC, extra: true }]),
          { ...body([DOC]), extra: true },
        ],
        invalid: [
          {},
          { name: 'Básica' },
          { documents: [DOC] },
          body([], 'Básica'),
          body([DOC], ''),
          body([DOC], '   '),
          body([DOC], 'x'.repeat(MAX_TEMPLATE_NAME_LENGTH + 1)),
          body([DOC], 42),
          body(many(MAX_TEMPLATE_DOCUMENTS + 1)),
          body('rg'),
          body(null),
          body(['rg']),
          body([null]),
          body([{ key: 'rg' }]),
          body([{ label: 'RG' }]),
          body([{ ...DOC, label: '  ' }]),
          body([{ ...DOC, label: 'x'.repeat(MAX_DOCUMENT_LABEL_LENGTH + 1) }]),
          body([{ ...DOC, label: 42 }]),
          body([{ ...DOC, key: '' }]),
          body([{ ...DOC, key: 'Rg' }]),
          body([{ ...DOC, key: 'carteira trabalho' }]),
          body([{ ...DOC, key: 'certidão' }]),
          body([{ ...DOC, key: 'x'.repeat(MAX_DOCUMENT_KEY_LENGTH + 1) }]),
          body([{ ...DOC, key: 7 }]),
          body([
            {
              ...DOC,
              instruction: 'x'.repeat(MAX_DOCUMENT_INSTRUCTION_LENGTH + 1),
            },
          ]),
          body([{ ...DOC, instruction: 7 }]),
          body([{ ...DOC, maxFiles: 0 }]),
          body([{ ...DOC, maxFiles: MAX_DOCUMENT_MAX_FILES + 1 }]),
          body([{ ...DOC, maxFiles: 1.5 }]),
          body([{ ...DOC, maxFiles: '2' }]),
          body([{ ...DOC, maxFiles: null }]),
          body([{ ...DOC, id: '1' }]),
          body([{ ...DOC, id: null }]),
          // Chave repetida no template.
          body([DOC, { label: 'RG verso', key: 'rg' }]),
        ],
      },
    );

    expect(mismatches).toEqual([]);
  });
});

describe('ListDocumentTemplatesQueryDto', () => {
  it('concorda com o contrato listDocumentTemplatesQuerySchema', async () => {
    const mismatches = await dtoParityMismatches(
      listDocumentTemplatesQuerySchema,
      ListDocumentTemplatesQueryDto,
      {
        // Como chega da query string: tudo texto.
        valid: [
          {},
          { page: '1', perPage: '20' },
          {
            page: String(MAX_TEMPLATES_PAGE),
            perPage: String(MAX_TEMPLATES_PER_PAGE),
          },
          { name: 'básica' },
          { name: '' },
        ],
        invalid: [
          { page: '0' },
          { page: '1.5' },
          { page: 'abc' },
          { page: '' },
          { page: String(MAX_TEMPLATES_PAGE + 1) },
          { perPage: '0' },
          { perPage: String(MAX_TEMPLATES_PER_PAGE + 1) },
          { name: 'x'.repeat(MAX_TEMPLATE_NAME_LENGTH + 1) },
        ],
      },
    );

    expect(mismatches).toEqual([]);
  });
});
