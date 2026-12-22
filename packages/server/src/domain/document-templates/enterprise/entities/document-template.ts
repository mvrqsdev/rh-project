import { type Either, left, right } from '../../../../core/either';
import { AggregateRoot } from '../../../../core/entities/aggregate-root';
import type { UniqueEntityID } from '../../../../core/entities/unique-entity-id';
import { ConcurrentUpdateError } from '../../../../core/errors/errors/concurrent-update-error';
import type { Optional } from '../../../../core/types/optional';
import type { InvalidDocumentKeyError } from '../../../shared/enterprise/errors/invalid-document-key-error';
import { DocumentKey } from '../../../shared/enterprise/value-objects/document-key';
import { InvalidDocumentTemplateError } from '../errors/invalid-document-template-error';
import { DocumentTemplateItem } from './document-template-item';
import { DocumentTemplateItemList } from './document-template-item-list';

export const MAX_TEMPLATE_NAME_LENGTH = 200;
export const MAX_TEMPLATE_DOCUMENTS = 50;
export const MAX_DOCUMENT_LABEL_LENGTH = 200;
export const MAX_DOCUMENT_INSTRUCTION_LENGTH = 1000;
export const MIN_DOCUMENT_MAX_FILES = 1;
export const MAX_DOCUMENT_MAX_FILES = 10;
export const DEFAULT_DOCUMENT_MAX_FILES = 1;

/**
 * Um documento como chega para criar ou editar o template. Com `id`, altera o
 * documento do template que tem esse id; sem `id`, é um documento novo.
 */
export interface DocumentTemplateDocumentInput {
  id?: string;
  label: string;
  key: string;
  /** Vazio ou só espaços: sem instrução. */
  instruction?: string | null;
  /** Sem valor: `DEFAULT_DOCUMENT_MAX_FILES`. */
  maxFiles?: number;
}

export type DocumentTemplateError =
  | InvalidDocumentTemplateError
  | InvalidDocumentKeyError
  | ConcurrentUpdateError;

export interface DocumentTemplateProps {
  /** `null`: template global, mantido pela TI. Senão, a empresa dona. */
  companyId: UniqueEntityID | null;
  name: string;
  /** Ao menos um documento, com chaves distintas. */
  items: DocumentTemplateItemList;
  createdAt: Date;
  updatedAt: Date | null;
}

// Template de documentação (#28): a lista de documentos que o RH costuma
// pedir, para pré-preencher a solicitação. Usar um template copia os
// documentos para a solicitação: editar ou excluir o template não muda as
// solicitações já criadas.
//
// Regras (`new` e `edit` recusam com o erro, sem mudar nada):
// - nome com algum caractere, até 200; único no escopo, sem diferenciar
//   maiúsculas e espaços (`nameKey`, conferido pelo service e pelo banco);
// - de 1 a 50 documentos, com chaves distintas;
// - documento: label com algum caractere, até 200; chave no formato do
//   `DocumentKey`; instrução até 1000; de 1 a 10 arquivos.
export class DocumentTemplate extends AggregateRoot<DocumentTemplateProps> {
  get companyId(): UniqueEntityID | null {
    return this.props.companyId;
  }

  get isGlobal(): boolean {
    return this.props.companyId === null;
  }

  get name(): string {
    return this.props.name;
  }

  /** O nome como ele é comparado para não repetir no escopo. */
  get nameKey(): string {
    return DocumentTemplate.nameKey(this.props.name);
  }

  /** A lista vigiada, para o repositório gravar a diferença. */
  get items(): DocumentTemplateItemList {
    return this.props.items;
  }

  /** Os documentos, em ordem. */
  get documents(): readonly DocumentTemplateItem[] {
    return this.props.items.getItems();
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }

  get updatedAt(): Date | null {
    return this.props.updatedAt;
  }

  /** Template desta empresa (um global não é de nenhuma). */
  belongsTo(companyId: string): boolean {
    return this.props.companyId?.toString() === companyId.toLowerCase();
  }

  /**
   * Troca o nome e a lista de documentos inteira: os enviados com `id`
   * são alterados, os sem `id` são novos e os que faltam são removidos. A
   * ordem enviada vira a ordem do template.
   */
  edit(input: {
    name: string;
    documents: DocumentTemplateDocumentInput[];
  }): Either<DocumentTemplateError, void> {
    const name = validateName(input.name);
    if (name.isLeft()) {
      return left(name.value);
    }

    const items = buildItems(input.documents, this.documents);
    if (items.isLeft()) {
      return left(items.value);
    }

    const renamed = name.value !== this.props.name;
    this.props.name = name.value;
    this.props.items.update(items.value);

    const list = this.props.items;
    if (
      renamed ||
      list.getNewItems().length > 0 ||
      list.getRemovedItems().length > 0 ||
      list.getUpdatedItems().length > 0
    ) {
      this.touch();
    }

    return right(undefined);
  }

  private touch(): void {
    this.props.updatedAt = new Date();
  }

  /**
   * Sem espaços nas pontas, com os espaços de dentro reduzidos a um, em
   * Unicode NFC e minúsculo: "Documentação  Básica" e "documentação básica"
   * são o mesmo nome.
   */
  static nameKey(name: string): string {
    return name.trim().replace(/\s+/g, ' ').normalize('NFC').toLowerCase();
  }

  /** Um template novo, com as regras. `companyId` nulo: global. */
  static new(input: {
    companyId: UniqueEntityID | null;
    name: string;
    documents: DocumentTemplateDocumentInput[];
  }): Either<DocumentTemplateError, DocumentTemplate> {
    const name = validateName(input.name);
    if (name.isLeft()) {
      return left(name.value);
    }

    const items = buildItems(input.documents, null);
    if (items.isLeft()) {
      return left(items.value);
    }

    return right(
      DocumentTemplate.create({
        companyId: input.companyId,
        name: name.value,
        items: new DocumentTemplateItemList(items.value),
      }),
    );
  }

  /** Monta o template sem regras (o repositório e os testes). */
  static create(
    props: Optional<DocumentTemplateProps, 'createdAt' | 'updatedAt'>,
    id?: UniqueEntityID,
  ): DocumentTemplate {
    return new DocumentTemplate(
      {
        ...props,
        createdAt: props.createdAt ?? new Date(),
        updatedAt: props.updatedAt ?? null,
      },
      id,
    );
  }
}

function validateName(
  raw: string,
): Either<InvalidDocumentTemplateError, string> {
  const name = raw.trim();
  if (name.length === 0 || characters(name) > MAX_TEMPLATE_NAME_LENGTH) {
    return left(
      new InvalidDocumentTemplateError(
        `O nome do template é obrigatório e tem até ${MAX_TEMPLATE_NAME_LENGTH} caracteres.`,
      ),
    );
  }
  return right(name);
}

/**
 * Valida os documentos enviados e monta a nova lista: os com `id` saem do
 * item atual com esse id (mesmo id, novos valores), os sem `id` são novos.
 * `current` nulo: template novo, em que nenhum documento tem `id`.
 */
function buildItems(
  documents: DocumentTemplateDocumentInput[],
  current: readonly DocumentTemplateItem[] | null,
): Either<DocumentTemplateError, DocumentTemplateItem[]> {
  if (documents.length === 0) {
    return left(
      new InvalidDocumentTemplateError('Inclua ao menos um documento.'),
    );
  }
  if (documents.length > MAX_TEMPLATE_DOCUMENTS) {
    return left(
      new InvalidDocumentTemplateError(
        `O template tem até ${MAX_TEMPLATE_DOCUMENTS} documentos.`,
      ),
    );
  }

  const keys = new Set<string>();
  const ids = new Set<string>();
  const items: DocumentTemplateItem[] = [];

  for (const [position, document] of documents.entries()) {
    const label = document.label.trim();
    if (label.length === 0 || characters(label) > MAX_DOCUMENT_LABEL_LENGTH) {
      return left(
        new InvalidDocumentTemplateError(
          `O nome do documento é obrigatório e tem até ${MAX_DOCUMENT_LABEL_LENGTH} caracteres.`,
        ),
      );
    }

    const key = DocumentKey.create(document.key);
    if (key.isLeft()) {
      return left(key.value);
    }
    if (keys.has(key.value.value)) {
      return left(
        new InvalidDocumentTemplateError(
          `A chave "${key.value.value}" está em mais de um documento.`,
        ),
      );
    }
    keys.add(key.value.value);

    const instruction = document.instruction?.trim() || null;
    if (
      instruction !== null &&
      characters(instruction) > MAX_DOCUMENT_INSTRUCTION_LENGTH
    ) {
      return left(
        new InvalidDocumentTemplateError(
          `A instrução tem até ${MAX_DOCUMENT_INSTRUCTION_LENGTH} caracteres.`,
        ),
      );
    }

    const maxFiles = document.maxFiles ?? DEFAULT_DOCUMENT_MAX_FILES;
    if (
      !Number.isInteger(maxFiles) ||
      maxFiles < MIN_DOCUMENT_MAX_FILES ||
      maxFiles > MAX_DOCUMENT_MAX_FILES
    ) {
      return left(
        new InvalidDocumentTemplateError(
          `A quantidade de arquivos vai de ${MIN_DOCUMENT_MAX_FILES} a ${MAX_DOCUMENT_MAX_FILES}.`,
        ),
      );
    }

    const props = {
      label,
      key: key.value,
      instruction,
      maxFiles,
      position,
    };

    if (document.id === undefined) {
      items.push(DocumentTemplateItem.create(props));
      continue;
    }

    if (current === null) {
      return left(
        new InvalidDocumentTemplateError(
          'Um template novo só tem documentos novos, sem id.',
        ),
      );
    }
    const id = document.id.toLowerCase();
    if (ids.has(id)) {
      return left(
        new InvalidDocumentTemplateError(
          'Um documento foi enviado duas vezes.',
        ),
      );
    }
    const existing = current.find((item) => item.id.toString() === id);
    if (!existing) {
      // O mais provável é a tela ter sido aberta antes de outra pessoa
      // remover o documento: 409, para o web recarregar o template.
      return left(
        new ConcurrentUpdateError(
          'Um dos documentos não está mais no template: ele foi alterado por outra pessoa. Recarregue e tente de novo.',
        ),
      );
    }
    ids.add(id);
    items.push(existing.with(props));
  }

  return right(items);
}

/**
 * Quantos caracteres o texto tem, contando um emoji como um (o `.length`
 * conta dois). É como o contrato (Zod) e o DTO contam: sem isso, um texto
 * aceito pelo web seria recusado aqui.
 */
function characters(text: string): number {
  return [...text].length;
}
