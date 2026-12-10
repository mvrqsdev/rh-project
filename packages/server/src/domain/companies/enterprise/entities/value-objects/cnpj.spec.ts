import { makeCnpj } from '../../../../../../test/factories/make-cnpj';
import { InvalidCnpjError } from '../../errors/invalid-cnpj-error';
import { Cnpj } from './cnpj';

describe('Cnpj', () => {
  it.each([
    ['numérico sem pontuação', '11222333000181', '11222333000181'],
    ['numérico com pontuação', '11.222.333/0001-81', '11222333000181'],
    // Exemplo da Receita Federal para o CNPJ alfanumérico.
    ['alfanumérico', '12.ABC.345/01DE-35', '12ABC34501DE35'],
    ['alfanumérico em minúsculas', '12abc34501de35', '12ABC34501DE35'],
  ])('aceita CNPJ %s', (_, raw, value) => {
    const result = Cnpj.create(raw);

    expect(result.isRight()).toBe(true);
    expect(result.isRight() && result.value.value).toBe(value);
  });

  it.each([
    ['com dígito verificador errado', '11222333000182'],
    ['alfanumérico com dígito errado', '12ABC34501DE36'],
    ['curto', '1122233300018'],
    ['longo', '112223330001811'],
    ['com letra no dígito verificador', '12ABC34501DE3A'],
    ['com caractere especial', '12ABC34501D#35'],
    ['com todos os dígitos iguais', '00000000000000'],
    ['vazio', ''],
  ])('recusa CNPJ %s', (_, raw) => {
    const result = Cnpj.create(raw);

    expect(result.isLeft()).toBe(true);
    expect(result.value).toBeInstanceOf(InvalidCnpjError);
  });

  it('aceita CNPJs gerados aleatoriamente, numéricos e alfanuméricos', () => {
    for (let i = 0; i < 200; i++) {
      const raw = makeCnpj({ alphanumeric: i % 2 === 0 });
      expect(Cnpj.create(raw).isRight()).toBe(true);
    }
  });

  it('formata com pontuação', () => {
    expect(Cnpj.fromTrusted('12ABC34501DE35').formatted).toBe(
      '12.ABC.345/01DE-35',
    );
  });

  it('dois CNPJs com o mesmo valor são iguais', () => {
    const a = Cnpj.create('11.222.333/0001-81');
    const b = Cnpj.create('11222333000181');

    expect(a.isRight() && b.isRight() && a.value.equals(b.value)).toBe(true);
  });
});
