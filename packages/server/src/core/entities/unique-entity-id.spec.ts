import { UniqueEntityID } from './unique-entity-id';

describe('UniqueEntityID', () => {
  it('gera um UUID quando não recebe valor', () => {
    const id = new UniqueEntityID();

    expect(id.toString()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
  });

  it('gera valores diferentes a cada instância', () => {
    expect(new UniqueEntityID().equals(new UniqueEntityID())).toBe(false);
  });

  it('usa o valor recebido', () => {
    const id = new UniqueEntityID('id-1');

    expect(id.toString()).toBe('id-1');
    expect(id.toValue()).toBe('id-1');
  });

  it('é igual a outro id com o mesmo valor', () => {
    expect(new UniqueEntityID('a').equals(new UniqueEntityID('a'))).toBe(true);
    expect(new UniqueEntityID('a').equals(new UniqueEntityID('b'))).toBe(false);
  });
});
