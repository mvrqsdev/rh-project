import { UniqueEntityID } from '../../../../core/entities/unique-entity-id';
import { ConcurrentUpdateError } from '../../../../core/errors/errors/concurrent-update-error';
import { InvalidDocumentKeyError } from '../../../shared/enterprise/errors/invalid-document-key-error';
import { makeDocumentTemplate } from '../../../../../test/factories/make-document-template';
import { InvalidDocumentTemplateError } from '../errors/invalid-document-template-error';
import {
  DEFAULT_DOCUMENT_MAX_FILES,
  DocumentTemplate,
  type DocumentTemplateDocumentInput,
  MAX_DOCUMENT_INSTRUCTION_LENGTH,
  MAX_DOCUMENT_LABEL_LENGTH,
  MAX_DOCUMENT_MAX_FILES,
  MAX_TEMPLATE_DOCUMENTS,
  MAX_TEMPLATE_NAME_LENGTH,
} from './document-template';

const rg: DocumentTemplateDocumentInput = { label: 'RG', key: 'rg' };

function documentsSummary(template: DocumentTemplate) {
  return template.documents.map((item) => ({
    label: item.label,
    key: item.key.value,
    instruction: item.instruction,
    maxFiles: item.maxFiles,
    position: item.position,
  }));
}

describe('DocumentTemplate', () => {
  describe('new', () => {
    it('cria o template com os documentos em ordem', () => {
      const companyId = new UniqueEntityID();

      const result = DocumentTemplate.new({
        companyId,
        name: '  Documentação Médica ',
        documents: [
          {
            label: ' Diploma de Medicina ',
            key: 'diploma_medicina',
            instruction: '  Frente e verso, legível. ',
            maxFiles: 2,
          },
          { label: 'CRM', key: 'crm', instruction: '   ' },
        ],
      });

      expect(result.isRight()).toBe(true);
      const template = result.value as DocumentTemplate;
      expect(template.name).toBe('Documentação Médica');
      expect(template.companyId).toBe(companyId);
      expect(template.isGlobal).toBe(false);
      expect(template.belongsTo(companyId.toString().toUpperCase())).toBe(true);
      expect(template.updatedAt).toBeNull();
      expect(documentsSummary(template)).toEqual([
        {
          label: 'Diploma de Medicina',
          key: 'diploma_medicina',
          instruction: 'Frente e verso, legível.',
          maxFiles: 2,
          position: 0,
        },
        {
          label: 'CRM',
          key: 'crm',
          instruction: null,
          maxFiles: DEFAULT_DOCUMENT_MAX_FILES,
          position: 1,
        },
      ]);
      // Os documentos de um template novo são a base da lista: o `create`
      // do repositório grava todos.
      expect(template.items.getItems()).toHaveLength(2);
      expect(template.items.getNewItems()).toEqual([]);
    });

    it('sem empresa, é global e não pertence a nenhuma', () => {
      const template = makeDocumentTemplate();

      expect(template.isGlobal).toBe(true);
      expect(template.belongsTo(new UniqueEntityID().toString())).toBe(false);
    });

    it.each<[string, string, DocumentTemplateDocumentInput[]]>([
      ['nome só com espaços', '   ', [rg]],
      ['nome longo demais', 'x'.repeat(MAX_TEMPLATE_NAME_LENGTH + 1), [rg]],
      ['sem documentos', 'Básica', []],
      [
        'documentos demais',
        'Básica',
        Array.from({ length: MAX_TEMPLATE_DOCUMENTS + 1 }, (_, index) => ({
          label: `Documento ${index}`,
          key: `doc_${index}`,
        })),
      ],
      ['label só com espaços', 'Básica', [{ ...rg, label: '  ' }]],
      [
        'label longo demais',
        'Básica',
        [{ ...rg, label: 'x'.repeat(MAX_DOCUMENT_LABEL_LENGTH + 1) }],
      ],
      ['chave repetida', 'Básica', [rg, { label: 'RG verso', key: 'rg' }]],
      [
        'instrução longa demais',
        'Básica',
        [
          {
            ...rg,
            instruction: 'x'.repeat(MAX_DOCUMENT_INSTRUCTION_LENGTH + 1),
          },
        ],
      ],
      ['zero arquivos', 'Básica', [{ ...rg, maxFiles: 0 }]],
      [
        'arquivos demais',
        'Básica',
        [{ ...rg, maxFiles: MAX_DOCUMENT_MAX_FILES + 1 }],
      ],
      ['arquivos fracionados', 'Básica', [{ ...rg, maxFiles: 1.5 }]],
      [
        'documento com id (não existe num template novo)',
        'Básica',
        [{ ...rg, id: new UniqueEntityID().toString() }],
      ],
    ])('recusa %s', (_, name, documents) => {
      const result = DocumentTemplate.new({ companyId: null, name, documents });

      expect(result.isLeft()).toBe(true);
      expect(result.value).toBeInstanceOf(InvalidDocumentTemplateError);
    });

    it('recusa chave fora do formato', () => {
      const result = DocumentTemplate.new({
        companyId: null,
        name: 'Básica',
        documents: [{ ...rg, key: 'Carteira de Trabalho' }],
      });

      expect(result.value).toBeInstanceOf(InvalidDocumentKeyError);
    });

    it('conta um emoji como um caractere, como o contrato', () => {
      const emoji = '📄';
      const atLimit = DocumentTemplate.new({
        companyId: null,
        name: emoji.repeat(MAX_TEMPLATE_NAME_LENGTH),
        documents: [
          {
            ...rg,
            label: emoji.repeat(MAX_DOCUMENT_LABEL_LENGTH),
            instruction: emoji.repeat(MAX_DOCUMENT_INSTRUCTION_LENGTH),
          },
        ],
      });
      const over = DocumentTemplate.new({
        companyId: null,
        name: emoji.repeat(MAX_TEMPLATE_NAME_LENGTH + 1),
        documents: [rg],
      });

      expect(atLimit.isRight()).toBe(true);
      expect(over.value).toBeInstanceOf(InvalidDocumentTemplateError);
    });

    it('aceita os limites', () => {
      const result = DocumentTemplate.new({
        companyId: null,
        name: 'x'.repeat(MAX_TEMPLATE_NAME_LENGTH),
        documents: Array.from({ length: MAX_TEMPLATE_DOCUMENTS }, (_, i) => ({
          label: 'x'.repeat(MAX_DOCUMENT_LABEL_LENGTH),
          key: `doc_${i}`,
          instruction: 'x'.repeat(MAX_DOCUMENT_INSTRUCTION_LENGTH),
          maxFiles: MAX_DOCUMENT_MAX_FILES,
        })),
      });

      expect(result.isRight()).toBe(true);
    });
  });

  describe('nameKey', () => {
    it('ignora maiúsculas, espaços nas pontas e espaços repetidos', () => {
      expect(DocumentTemplate.nameKey('  Documentação   Básica ')).toBe(
        DocumentTemplate.nameKey('documentação básica'),
      );
    });

    it('mantém os acentos', () => {
      expect(DocumentTemplate.nameKey('Documentação')).not.toBe(
        DocumentTemplate.nameKey('Documentacao'),
      );
    });

    it('trata a mesma letra acentuada em NFC e NFD como igual', () => {
      expect(DocumentTemplate.nameKey('Médica'.normalize('NFD'))).toBe(
        DocumentTemplate.nameKey('Médica'),
      );
    });
  });

  describe('edit', () => {
    function loaded(): DocumentTemplate {
      const template = makeDocumentTemplate({
        documents: [
          { label: 'RG', key: 'rg' },
          { label: 'CPF', key: 'cpf' },
          { label: 'CNH', key: 'cnh' },
        ],
      });
      // Como se viesse do banco: a lista atual é a base.
      template.items.commit();
      return template;
    }

    function idOf(template: DocumentTemplate, key: string): string {
      return template.documents
        .find((item) => item.key.value === key)!
        .id.toString();
    }

    it('altera, adiciona, remove e reordena, e o repositório vê a diferença', () => {
      const template = loaded();
      const [rgItem, cpfItem, cnhItem] = template.documents;

      const result = template.edit({
        name: 'Documentação Básica',
        documents: [
          { id: idOf(template, 'cpf'), label: 'CPF', key: 'cpf' },
          {
            id: idOf(template, 'rg').toUpperCase(),
            label: 'RG (frente e verso)',
            key: 'rg',
            maxFiles: 2,
          },
          { label: 'Comprovante de residência', key: 'comprovante' },
        ],
      });

      expect(result.isRight()).toBe(true);
      expect(documentsSummary(template).map((item) => item.key)).toEqual([
        'cpf',
        'rg',
        'comprovante',
      ]);
      // Os documentos alterados mantêm o id.
      expect(template.documents[0].id).toBe(cpfItem.id);
      expect(template.documents[1].id).toBe(rgItem.id);
      expect(template.items.getRemovedItems()).toEqual([cnhItem]);
      expect(template.items.getNewItems()).toEqual([template.documents[2]]);
      // O CPF só mudou de posição; o RG, de posição e de conteúdo.
      expect(template.items.getUpdatedItems()).toEqual([
        template.documents[0],
        template.documents[1],
      ]);
      expect(template.updatedAt).toBeInstanceOf(Date);
    });

    it('documento que não está mais no template: conflito (a tela está desatualizada)', () => {
      const template = loaded();

      const result = template.edit({
        name: 'Outro nome',
        documents: [{ ...rg, id: new UniqueEntityID().toString() }],
      });

      expect(result.value).toBeInstanceOf(ConcurrentUpdateError);
      expect(template.name).toBe('Documentação Básica');
      expect(template.updatedAt).toBeNull();
    });

    it('sem mudança nenhuma, não marca o template como alterado', () => {
      const template = loaded();

      const result = template.edit({
        name: ' Documentação Básica ',
        documents: template.documents.map((item) => ({
          id: item.id.toString(),
          label: item.label,
          key: item.key.value,
          instruction: item.instruction,
          maxFiles: item.maxFiles,
        })),
      });

      expect(result.isRight()).toBe(true);
      expect(template.items.getUpdatedItems()).toEqual([]);
      expect(template.updatedAt).toBeNull();
    });

    it('só renomear marca como alterado', () => {
      const template = loaded();

      template.edit({
        name: 'Admissão',
        documents: template.documents.map((item) => ({
          id: item.id.toString(),
          label: item.label,
          key: item.key.value,
        })),
      });

      expect(template.name).toBe('Admissão');
      expect(template.updatedAt).toBeInstanceOf(Date);
    });

    it('trocar a chave entre dois documentos não acusa chave repetida', () => {
      const template = loaded();

      const result = template.edit({
        name: 'Básica',
        documents: [
          { id: idOf(template, 'rg'), label: 'RG', key: 'cpf' },
          { id: idOf(template, 'cpf'), label: 'CPF', key: 'rg' },
        ],
      });

      expect(result.isRight()).toBe(true);
    });

    it.each<
      [string, (template: DocumentTemplate) => DocumentTemplateDocumentInput[]]
    >([
      [
        'o mesmo documento duas vezes',
        (template) => [
          { id: idOf(template, 'rg'), label: 'RG', key: 'rg' },
          { id: idOf(template, 'rg'), label: 'RG 2', key: 'rg2' },
        ],
      ],
      ['sem documentos', () => []],
      [
        'chave repetida',
        (template) => [
          { id: idOf(template, 'rg'), label: 'RG', key: 'rg' },
          { label: 'Outro', key: 'rg' },
        ],
      ],
    ])('recusa %s sem mudar nada', (_, documents) => {
      const template = loaded();
      const before = [...template.documents];

      const result = template.edit({
        name: 'Outro nome',
        documents: documents(template),
      });

      expect(result.isLeft()).toBe(true);
      expect(result.value).toBeInstanceOf(InvalidDocumentTemplateError);
      expect(template.name).toBe('Documentação Básica');
      expect(template.documents).toEqual(before);
      expect(template.items.getNewItems()).toEqual([]);
      expect(template.items.getRemovedItems()).toEqual([]);
      expect(template.updatedAt).toBeNull();
    });
  });
});
