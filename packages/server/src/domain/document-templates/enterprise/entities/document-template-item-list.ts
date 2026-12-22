import { WatchedList } from '../../../../core/entities/watched-list';
import type { DocumentTemplateItem } from './document-template-item';

// Os documentos do template, em ordem. O repositório grava só os documentos
// novos, os removidos e os alterados (inclusive de posição) desde que o
// template foi carregado.
export class DocumentTemplateItemList extends WatchedList<DocumentTemplateItem> {
  compareItems(a: DocumentTemplateItem, b: DocumentTemplateItem): boolean {
    return a.id.equals(b.id);
  }

  protected hasChanged(
    before: DocumentTemplateItem,
    after: DocumentTemplateItem,
  ): boolean {
    return !before.hasSameContentAs(after);
  }
}
