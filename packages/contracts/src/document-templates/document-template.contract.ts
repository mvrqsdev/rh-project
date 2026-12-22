import { z } from 'zod';

// Templates de documentação (#28): listas de documentos que o RH costuma
// pedir, para pré-preencher a solicitação de documentação. Dois escopos:
// - `global`: mantido só pela TI (administradores), visível em todas as
//   empresas, somente leitura para o RH;
// - `company`: mantido pelo RH da empresa ativa, visível só nela.

/** Tamanho máximo do nome do template. */
export const MAX_TEMPLATE_NAME_LENGTH = 200;

/** Quantos documentos um template pode ter. */
export const MAX_TEMPLATE_DOCUMENTS = 50;

/** Tamanho máximo do nome do documento que o colaborador vê. */
export const MAX_DOCUMENT_LABEL_LENGTH = 200;

/** Tamanho máximo da chave do documento. */
export const MAX_DOCUMENT_KEY_LENGTH = 100;

/** Tamanho máximo da instrução para o colaborador. */
export const MAX_DOCUMENT_INSTRUCTION_LENGTH = 1000;

/** Quantos arquivos o colaborador pode enviar num documento: de 1 a 10. */
export const MIN_DOCUMENT_MAX_FILES = 1;
export const MAX_DOCUMENT_MAX_FILES = 10;
export const DEFAULT_DOCUMENT_MAX_FILES = 1;

/**
 * Chave do documento: minúsculas, números, `_` e `-` (ex.: `diploma_medicina`).
 * Única dentro do template.
 */
export const DOCUMENT_KEY_PATTERN = /^[a-z0-9_-]+$/;

/** Paginação das listagens de templates. */
export const MAX_TEMPLATES_PER_PAGE = 100;
export const MAX_TEMPLATES_PAGE = 10_000;

export const DOCUMENT_TEMPLATE_SCOPES = ['global', 'company'] as const;
export type DocumentTemplateScope = (typeof DOCUMENT_TEMPLATE_SCOPES)[number];

// Nome com pelo menos um caractere que não é espaço. O server tira os
// espaços das pontas ao gravar.
const templateName = z
  .string()
  .max(MAX_TEMPLATE_NAME_LENGTH)
  .regex(/\S/, 'Informe o nome do template.');

// Um documento do template no envio. Com `id`, altera o documento que já
// existe no template; sem `id`, é um documento novo. Os documentos que não
// forem enviados são removidos. A ordem do array é a ordem do template.
export const documentTemplateDocumentRequestSchema = z.object({
  id: z.uuid().optional(),
  label: z
    .string()
    .max(MAX_DOCUMENT_LABEL_LENGTH)
    .regex(/\S/, 'Informe o nome do documento.'),
  key: z
    .string()
    .min(1, 'Informe a chave do documento.')
    .max(MAX_DOCUMENT_KEY_LENGTH)
    .regex(
      DOCUMENT_KEY_PATTERN,
      'Use só letras minúsculas, números, "_" e "-".',
    ),
  /** Vazio ou só espaços: sem instrução. */
  instruction: z.string().max(MAX_DOCUMENT_INSTRUCTION_LENGTH).nullish(),
  /** Sem valor: `DEFAULT_DOCUMENT_MAX_FILES`. */
  maxFiles: z
    .number()
    .int()
    .min(MIN_DOCUMENT_MAX_FILES)
    .max(MAX_DOCUMENT_MAX_FILES)
    .optional(),
});

export type DocumentTemplateDocumentRequest = z.infer<
  typeof documentTemplateDocumentRequestSchema
>;

// POST e PUT de /global-document-templates (só admin) e de
// /document-templates (empresa ativa). Ao menos um documento, e a chave não
// se repete no template: a chave repetida vira um erro no campo `key` do
// segundo documento, para o formulário mostrar onde está.
export const documentTemplateRequestSchema = z.object({
  name: templateName,
  documents: z
    .array(documentTemplateDocumentRequestSchema)
    .min(1, 'Inclua ao menos um documento.')
    .max(MAX_TEMPLATE_DOCUMENTS)
    .superRefine((documents, context) => {
      const seen = new Set<string>();
      documents.forEach((document, index) => {
        if (seen.has(document.key)) {
          context.addIssue({
            code: 'custom',
            path: [index, 'key'],
            message: 'Essa chave já está em outro documento.',
          });
        }
        seen.add(document.key);
      });
    }),
});

export type DocumentTemplateRequest = z.infer<
  typeof documentTemplateRequestSchema
>;

// GET /global-document-templates e GET /document-templates
// (?page=1&perPage=20&name=basica). Ordenada pelo nome; `name` procura parte
// do nome, sem diferenciar maiúsculas.
export const listDocumentTemplatesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(MAX_TEMPLATES_PAGE).optional(),
  perPage: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_TEMPLATES_PER_PAGE)
    .optional(),
  name: z.string().max(MAX_TEMPLATE_NAME_LENGTH).optional(),
});

export type ListDocumentTemplatesQuery = z.infer<
  typeof listDocumentTemplatesQuerySchema
>;

// Um documento do template nas respostas, na ordem do template.
export const documentTemplateDocumentSchema = z.object({
  id: z.uuid(),
  label: z.string(),
  key: z.string().regex(DOCUMENT_KEY_PATTERN),
  instruction: z.string().nullable(),
  maxFiles: z
    .number()
    .int()
    .min(MIN_DOCUMENT_MAX_FILES)
    .max(MAX_DOCUMENT_MAX_FILES),
});

export type DocumentTemplateDocumentDTO = z.infer<
  typeof documentTemplateDocumentSchema
>;

// O template nas respostas. `scope: 'global'` é somente leitura para o RH.
export const documentTemplateSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  scope: z.enum(DOCUMENT_TEMPLATE_SCOPES),
  documents: z.array(documentTemplateDocumentSchema),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime().nullable(),
});

export type DocumentTemplateDTO = z.infer<typeof documentTemplateSchema>;

// POST, GET /:id e PUT /:id.
export const documentTemplateResponseSchema = z.object({
  template: documentTemplateSchema,
});

export type DocumentTemplateResponse = z.infer<
  typeof documentTemplateResponseSchema
>;

// GET /global-document-templates e GET /document-templates.
export const documentTemplateListResponseSchema = z.object({
  templates: z.array(documentTemplateSchema),
  total: z.number().int().min(0),
  page: z.number().int().min(1),
  perPage: z.number().int().min(1),
});

export type DocumentTemplateListResponse = z.infer<
  typeof documentTemplateListResponseSchema
>;
