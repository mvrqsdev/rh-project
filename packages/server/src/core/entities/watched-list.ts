// Lista filha de um agregado que rastreia o que mudou desde que foi carregada,
// para o repositório persistir só a diferença (inserir os novos, apagar os
// removidos) em vez de regravar a lista inteira. Depois de salvar, o
// repositório chama `commit()` para os itens atuais virarem a nova base.
//
//   class RequestDocumentList extends WatchedList<RequestDocument> {
//     compareItems(a, b) { return a.id.equals(b.id); }
//   }
//
// Itens imutáveis também podem ser alterados: `update()` troca o item por
// outro com o mesmo id, e a subclasse que implementa `hasChanged` passa a
// devolver os alterados em `getUpdatedItems()`.
export abstract class WatchedList<T> {
  private currentItems: T[];
  private initial: T[];
  private newItems: T[] = [];
  private removedItems: T[] = [];

  constructor(initialItems: T[] = []) {
    this.currentItems = [...initialItems];
    this.initial = [...initialItems];
  }

  /** Diz se dois itens representam o mesmo elemento (ex.: mesmo id). */
  abstract compareItems(a: T, b: T): boolean;

  getItems(): readonly T[] {
    return this.currentItems;
  }

  getNewItems(): readonly T[] {
    return this.newItems;
  }

  getRemovedItems(): readonly T[] {
    return this.removedItems;
  }

  /**
   * Itens que já estavam na base e continuam na lista, mas mudaram
   * (`hasChanged` entre o item da base e o atual). Para listas de itens
   * imutáveis, alterados com `update()`: um item alterado no lugar é o mesmo
   * objeto da base e não aparece aqui.
   */
  getUpdatedItems(): readonly T[] {
    return this.currentItems.filter((item) => {
      const before = this.initial.find((other) =>
        this.compareItems(other, item),
      );
      return before !== undefined && this.hasChanged(before, item);
    });
  }

  /** Diz se o item mudou desde a base. Sem sobrescrever, nunca muda. */
  protected hasChanged(_before: T, _after: T): boolean {
    return false;
  }

  /** Chamado pelo repositório após salvar: os itens atuais viram a base. */
  commit(): void {
    this.initial = [...this.currentItems];
    this.newItems = [];
    this.removedItems = [];
  }

  exists(item: T): boolean {
    return this.contains(this.currentItems, item);
  }

  add(item: T): void {
    if (this.contains(this.removedItems, item)) {
      this.removedItems = this.without(this.removedItems, item);
    }

    if (
      !this.contains(this.initial, item) &&
      !this.contains(this.newItems, item)
    ) {
      this.newItems.push(item);
    }

    if (!this.exists(item)) {
      this.currentItems.push(item);
    }
  }

  remove(item: T): void {
    if (!this.exists(item)) return;

    this.currentItems = this.without(this.currentItems, item);

    if (this.contains(this.newItems, item)) {
      this.newItems = this.without(this.newItems, item);
      return;
    }

    if (!this.contains(this.removedItems, item)) {
      this.removedItems.push(item);
    }
  }

  /** Substitui a lista inteira e recalcula novos e removidos em relação à original. */
  update(items: T[]): void {
    this.newItems = items.filter((item) => !this.contains(this.initial, item));
    this.removedItems = this.initial.filter(
      (item) => !this.contains(items, item),
    );
    this.currentItems = [...items];
  }

  private contains(list: T[], item: T): boolean {
    return list.some((other) => this.compareItems(other, item));
  }

  private without(list: T[], item: T): T[] {
    return list.filter((other) => !this.compareItems(other, item));
  }
}
