import { WatchedList } from './watched-list';

class NumberList extends WatchedList<number> {
  compareItems(a: number, b: number): boolean {
    return a === b;
  }
}

describe('WatchedList', () => {
  it('começa com os itens iniciais e sem mudanças', () => {
    const list = new NumberList([1, 2, 3]);

    expect(list.getItems()).toEqual([1, 2, 3]);
    expect(list.getNewItems()).toEqual([]);
    expect(list.getRemovedItems()).toEqual([]);
  });

  it('add registra item novo', () => {
    const list = new NumberList([1, 2]);

    list.add(3);

    expect(list.getItems()).toEqual([1, 2, 3]);
    expect(list.getNewItems()).toEqual([3]);
  });

  it('add de item já existente não duplica', () => {
    const list = new NumberList([1, 2]);

    list.add(2);

    expect(list.getItems()).toEqual([1, 2]);
    expect(list.getNewItems()).toEqual([]);
  });

  it('remove registra item removido', () => {
    const list = new NumberList([1, 2, 3]);

    list.remove(2);

    expect(list.getItems()).toEqual([1, 3]);
    expect(list.getRemovedItems()).toEqual([2]);
  });

  it('remover um item novo só desfaz a inclusão', () => {
    const list = new NumberList([1]);

    list.add(2);
    list.remove(2);

    expect(list.getItems()).toEqual([1]);
    expect(list.getNewItems()).toEqual([]);
    expect(list.getRemovedItems()).toEqual([]);
  });

  it('adicionar de volta um item removido só desfaz a remoção', () => {
    const list = new NumberList([1, 2]);

    list.remove(2);
    list.add(2);

    expect(list.getItems()).toEqual([1, 2]);
    expect(list.getNewItems()).toEqual([]);
    expect(list.getRemovedItems()).toEqual([]);
  });

  it('remove de item inexistente não faz nada', () => {
    const list = new NumberList([1]);

    list.remove(9);

    expect(list.getItems()).toEqual([1]);
    expect(list.getRemovedItems()).toEqual([]);
  });

  it('exists verifica os itens atuais', () => {
    const list = new NumberList([1]);

    list.add(2);
    list.remove(1);

    expect(list.exists(2)).toBe(true);
    expect(list.exists(1)).toBe(false);
  });

  it('update substitui a lista e calcula a diferença com a original', () => {
    const list = new NumberList([1, 2, 3]);

    list.update([1, 3, 4, 5]);

    expect(list.getItems()).toEqual([1, 3, 4, 5]);
    expect(list.getNewItems()).toEqual([4, 5]);
    expect(list.getRemovedItems()).toEqual([2]);
  });

  it('update pode ser chamado mais de uma vez', () => {
    const list = new NumberList([1, 2]);

    list.update([1, 3]);
    list.update([2, 4]);

    expect(list.getItems()).toEqual([2, 4]);
    expect(list.getNewItems()).toEqual([4]);
    expect(list.getRemovedItems()).toEqual([1]);
  });

  it('commit (após o save) torna os itens atuais a nova base', () => {
    const list = new NumberList([1, 2]);
    list.add(3);
    list.remove(1);

    list.commit();

    expect(list.getItems()).toEqual([2, 3]);
    expect(list.getNewItems()).toEqual([]);
    expect(list.getRemovedItems()).toEqual([]);

    list.add(4);
    list.remove(3);

    expect(list.getNewItems()).toEqual([4]);
    expect(list.getRemovedItems()).toEqual([3]);
  });

  it('update depois do commit compara com a nova base', () => {
    const list = new NumberList([1, 2]);
    list.add(3);
    list.commit();

    list.update([2]);

    // A base agora é [1, 2, 3]: 1 e 3 saíram.
    expect(list.getNewItems()).toEqual([]);
    expect(list.getRemovedItems()).toEqual([1, 3]);
  });

  it('compara itens pelo compareItems (objetos por id)', () => {
    class ItemList extends WatchedList<{ id: string }> {
      compareItems(a: { id: string }, b: { id: string }) {
        return a.id === b.id;
      }
    }
    const list = new ItemList([{ id: 'a' }]);

    list.add({ id: 'a' });
    list.remove({ id: 'a' });

    expect(list.getItems()).toEqual([]);
    expect(list.getRemovedItems()).toEqual([{ id: 'a' }]);
  });
});
