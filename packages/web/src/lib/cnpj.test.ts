import { describe, expect, it } from 'vitest';
import { formatCnpj, isValidCnpj } from './cnpj';

describe('formatCnpj', () => {
  it.each([
    ['', ''],
    ['1', '1'],
    ['11', '11'],
    ['112', '11.2'],
    ['11222', '11.222'],
    ['112223', '11.222.3'],
    ['11222333', '11.222.333'],
    ['112223330', '11.222.333/0'],
    ['112223330001', '11.222.333/0001'],
    ['1122233300018', '11.222.333/0001-8'],
    ['11222333000181', '11.222.333/0001-81'],
  ])('mascara %j enquanto se digita', (typed, masked) => {
    expect(formatCnpj(typed)).toBe(masked);
  });

  it('põe as letras do alfanumérico em maiúsculas', () => {
    expect(formatCnpj('12abc34501de35')).toBe('12.ABC.345/01DE-35');
  });

  it('aceita um CNPJ colado com máscara e descarta o excesso', () => {
    expect(formatCnpj('11.222.333/0001-81')).toBe('11.222.333/0001-81');
    expect(formatCnpj(' 11.222.333/0001-81999 ')).toBe('11.222.333/0001-81');
  });

  it('apagar a pontuação deixa o caractere anterior', () => {
    // Backspace logo depois do ponto: o campo fica com "11." e a máscara
    // devolve "11", sem prender o cursor.
    expect(formatCnpj('11.')).toBe('11');
  });
});

// Os mesmos casos do `cnpj.spec.ts` do server.
describe('isValidCnpj', () => {
  it.each([
    ['numérico sem pontuação', '11222333000181'],
    ['numérico com pontuação', '11.222.333/0001-81'],
    ['alfanumérico', '12.ABC.345/01DE-35'],
    ['alfanumérico em minúsculas', '12abc34501de35'],
  ])('aceita CNPJ %s', (_, cnpj) => {
    expect(isValidCnpj(cnpj)).toBe(true);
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
  ])('recusa CNPJ %s', (_, cnpj) => {
    expect(isValidCnpj(cnpj)).toBe(false);
  });
});
