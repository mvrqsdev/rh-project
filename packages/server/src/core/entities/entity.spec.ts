import { Entity } from './entity';
import { UniqueEntityID } from './unique-entity-id';

interface NameProps {
  name: string;
}

class Person extends Entity<NameProps> {
  get name() {
    return this.props.name;
  }

  static create(props: NameProps, id?: UniqueEntityID) {
    return new Person(props, id);
  }
}

class Company extends Entity<NameProps> {
  static create(props: NameProps, id?: UniqueEntityID) {
    return new Company(props, id);
  }
}

describe('Entity', () => {
  it('gera um id quando não recebe', () => {
    const person = Person.create({ name: 'Ana' });

    expect(person.id).toBeInstanceOf(UniqueEntityID);
    expect(person.name).toBe('Ana');
  });

  it('usa o id recebido', () => {
    const id = new UniqueEntityID('p-1');

    expect(Person.create({ name: 'Ana' }, id).id).toBe(id);
  });

  it('igualdade é pelo id, não pelas propriedades', () => {
    const id = new UniqueEntityID('p-1');
    const ana = Person.create({ name: 'Ana' }, id);
    const sameIdOtherName = Person.create({ name: 'Bia' }, id);

    expect(ana.equals(sameIdOtherName)).toBe(true);
    expect(
      Person.create({ name: 'Ana' }).equals(Person.create({ name: 'Ana' })),
    ).toBe(false);
  });

  it('é igual a si mesma', () => {
    const person = Person.create({ name: 'Ana' });

    expect(person.equals(person)).toBe(true);
  });

  it('entidades de classes diferentes com o mesmo id não são iguais', () => {
    const id = new UniqueEntityID('x');
    const person = Person.create({ name: 'Ana' }, id);
    const company = Company.create({ name: 'Ana' }, id);

    expect(person.equals(company)).toBe(false);
  });
});
