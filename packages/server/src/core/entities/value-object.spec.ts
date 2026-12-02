import { ValueObject } from './value-object';

interface AddressProps {
  street: string;
  number: number;
  tags: string[];
  since: Date;
}

class Address extends ValueObject<AddressProps> {
  static create(props: AddressProps) {
    return new Address(props);
  }
}

class Cpf extends ValueObject<{ value: string }> {
  static create(value: string) {
    return new Cpf({ value });
  }
}

class Rg extends ValueObject<{ value: string }> {
  static create(value: string) {
    return new Rg({ value });
  }
}

const props = (): AddressProps => ({
  street: 'Rua A',
  number: 10,
  tags: ['casa'],
  since: new Date('2026-01-01'),
});

describe('ValueObject', () => {
  it('igualdade é pelo valor, inclusive em arrays e datas', () => {
    expect(Address.create(props()).equals(Address.create(props()))).toBe(true);
  });

  it('a ordem das propriedades não importa', () => {
    const { street, number, tags, since } = props();

    expect(
      Address.create(props()).equals(
        Address.create({ since, tags, number, street }),
      ),
    ).toBe(true);
  });

  it('valores diferentes não são iguais', () => {
    const address = Address.create(props());

    expect(address.equals(Address.create({ ...props(), number: 11 }))).toBe(
      false,
    );
    expect(
      address.equals(
        Address.create({ ...props(), since: new Date('2026-01-02') }),
      ),
    ).toBe(false);
  });

  it('value objects de classes diferentes com o mesmo valor não são iguais', () => {
    expect(Cpf.create('123').equals(Rg.create('123'))).toBe(false);
  });
});
