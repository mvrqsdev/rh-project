import { Entity } from '../../../../core/entities/entity';
import type { UniqueEntityID } from '../../../../core/entities/unique-entity-id';
import type { DocumentKey } from '../../../shared/enterprise/value-objects/document-key';

export interface DocumentTemplateItemProps {
  /** O nome que o colaborador vê (ex.: "Diploma de Medicina"). */
  label: string;
  /** Única dentro do template. */
  key: DocumentKey;
  /** Orientação para o colaborador, ou `null`. */
  instruction: string | null;
  /** De 1 a 10. */
  maxFiles: number;
  /** Posição no template, a partir de 0. */
  position: number;
}

// Um documento do template. Imutável: alterar gera outro item com o mesmo id
// (`with`), e a `DocumentTemplateItemList` compara com o da base para o
// repositório gravar só os documentos que mudaram.
export class DocumentTemplateItem extends Entity<DocumentTemplateItemProps> {
  get label(): string {
    return this.props.label;
  }

  get key(): DocumentKey {
    return this.props.key;
  }

  get instruction(): string | null {
    return this.props.instruction;
  }

  get maxFiles(): number {
    return this.props.maxFiles;
  }

  get position(): number {
    return this.props.position;
  }

  /** Uma cópia com o mesmo id e as propriedades trocadas. */
  with(changes: Partial<DocumentTemplateItemProps>): DocumentTemplateItem {
    return new DocumentTemplateItem({ ...this.props, ...changes }, this.id);
  }

  /** Mesmo conteúdo e mesma posição (o id não entra na comparação). */
  hasSameContentAs(other: DocumentTemplateItem): boolean {
    return (
      this.props.label === other.label &&
      this.props.key.equals(other.key) &&
      this.props.instruction === other.instruction &&
      this.props.maxFiles === other.maxFiles &&
      this.props.position === other.position
    );
  }

  /** Sem regras: quem valida é o `DocumentTemplate` (ou o banco, de onde veio). */
  static create(
    props: DocumentTemplateItemProps,
    id?: UniqueEntityID,
  ): DocumentTemplateItem {
    return new DocumentTemplateItem(props, id);
  }
}
