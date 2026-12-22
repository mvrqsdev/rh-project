import { describe, expect, it } from 'vitest';
import {
  documentTemplateListResponseSchema,
  documentTemplateRequestSchema,
  listDocumentTemplatesQuerySchema,
  MAX_DOCUMENT_INSTRUCTION_LENGTH,
  MAX_DOCUMENT_KEY_LENGTH,
  MAX_DOCUMENT_LABEL_LENGTH,
  MAX_DOCUMENT_MAX_FILES,
  MAX_TEMPLATE_DOCUMENTS,
  MAX_TEMPLATE_NAME_LENGTH,
  MAX_TEMPLATES_PER_PAGE,
} from './document-template.contract.js';

const ID = '7d444840-9dc0-41e6-8a5c-1b5a6c4a6c2e';
const document = { label: 'RG', key: 'rg' };

function body(documents: unknown[] = [document], name = 'Documentação Básica') {
  return { name, documents };
}

describe('documentTemplateRequestSchema', () => {
  it.each([
    ['um documento mínimo', body()],
    [
      'um documento completo',
      body([
        {
          id: ID,
          label: 'Diploma de Medicina',
          key: 'diploma_medicina-2',
          instruction: 'Frente e verso, legível.',
          maxFiles: MAX_DOCUMENT_MAX_FILES,
        },
      ]),
    ],
    ['instrução nula', body([{ ...document, instruction: null }])],
    ['instrução vazia', body([{ ...document, instruction: '' }])],
    ['nome no limite', body(undefined, 'x'.repeat(MAX_TEMPLATE_NAME_LENGTH))],
    [
      'documentos no limite',
      body(
        Array.from({ length: MAX_TEMPLATE_DOCUMENTS }, (_, index) => ({
          label: `Documento ${index}`,
          key: `doc_${index}`,
        })),
      ),
    ],
    [
      'textos no limite',
      body([
        {
          label: 'x'.repeat(MAX_DOCUMENT_LABEL_LENGTH),
          key: 'x'.repeat(MAX_DOCUMENT_KEY_LENGTH),
          instruction: 'x'.repeat(MAX_DOCUMENT_INSTRUCTION_LENGTH),
        },
      ]),
    ],
  ])('aceita %s', (_, value) => {
    expect(documentTemplateRequestSchema.safeParse(value).success).toBe(true);
  });

  it.each([
    ['nome só com espaços', body(undefined, '   ')],
    [
      'nome longo demais',
      body(undefined, 'x'.repeat(MAX_TEMPLATE_NAME_LENGTH + 1)),
    ],
    ['sem documentos', body([])],
    [
      'documentos demais',
      body(
        Array.from({ length: MAX_TEMPLATE_DOCUMENTS + 1 }, (_, index) => ({
          label: `Documento ${index}`,
          key: `doc_${index}`,
        })),
      ),
    ],
    ['label só com espaços', body([{ ...document, label: ' ' }])],
    [
      'label longo demais',
      body([{ ...document, label: 'x'.repeat(MAX_DOCUMENT_LABEL_LENGTH + 1) }]),
    ],
    ['chave vazia', body([{ ...document, key: '' }])],
    ['chave com maiúscula', body([{ ...document, key: 'Rg' }])],
    ['chave com espaço', body([{ ...document, key: 'carteira trabalho' }])],
    ['chave com acento', body([{ ...document, key: 'certidão' }])],
    [
      'chave longa demais',
      body([{ ...document, key: 'x'.repeat(MAX_DOCUMENT_KEY_LENGTH + 1) }]),
    ],
    [
      'instrução longa demais',
      body([
        {
          ...document,
          instruction: 'x'.repeat(MAX_DOCUMENT_INSTRUCTION_LENGTH + 1),
        },
      ]),
    ],
    ['zero arquivos', body([{ ...document, maxFiles: 0 }])],
    [
      'arquivos demais',
      body([{ ...document, maxFiles: MAX_DOCUMENT_MAX_FILES + 1 }]),
    ],
    ['arquivos fracionados', body([{ ...document, maxFiles: 1.5 }])],
    ['arquivos como texto', body([{ ...document, maxFiles: '2' }])],
    ['id que não é UUID', body([{ ...document, id: '1' }])],
  ])('recusa %s', (_, value) => {
    expect(documentTemplateRequestSchema.safeParse(value).success).toBe(false);
  });

  it('acusa a chave repetida no campo do segundo documento', () => {
    const result = documentTemplateRequestSchema.safeParse(
      body([
        { label: 'RG', key: 'rg' },
        { label: 'CPF', key: 'cpf' },
        { label: 'RG (verso)', key: 'rg' },
      ]),
    );

    expect(result.success).toBe(false);
    expect(result.error?.issues).toEqual([
      expect.objectContaining({
        path: ['documents', 2, 'key'],
        message: 'Essa chave já está em outro documento.',
      }),
    ]);
  });
});

describe('listDocumentTemplatesQuerySchema', () => {
  it('converte os números da query string', () => {
    expect(
      listDocumentTemplatesQuerySchema.parse({
        page: '2',
        perPage: '50',
        name: 'básica',
      }),
    ).toEqual({ page: 2, perPage: 50, name: 'básica' });
  });

  it.each([
    [{ page: '0' }],
    [{ page: '1.5' }],
    [{ perPage: String(MAX_TEMPLATES_PER_PAGE + 1) }],
    [{ name: 'x'.repeat(MAX_TEMPLATE_NAME_LENGTH + 1) }],
  ])('recusa %j', (query) => {
    expect(listDocumentTemplatesQuerySchema.safeParse(query).success).toBe(
      false,
    );
  });
});

describe('documentTemplateListResponseSchema', () => {
  it('aceita uma página com um template global', () => {
    expect(
      documentTemplateListResponseSchema.safeParse({
        templates: [
          {
            id: ID,
            name: 'Documentação Básica',
            scope: 'global',
            documents: [
              {
                id: ID,
                label: 'RG',
                key: 'rg',
                instruction: null,
                maxFiles: 2,
              },
            ],
            createdAt: '2026-12-22T12:00:00.000Z',
            updatedAt: null,
          },
        ],
        total: 1,
        page: 1,
        perPage: 20,
      }).success,
    ).toBe(true);
  });
});
