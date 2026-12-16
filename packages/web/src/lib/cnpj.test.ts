import { describe, expect, it } from 'vitest';
import { editCnpj, formatCnpj, isValidCnpj } from './cnpj';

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

describe('editCnpj', () => {
  const full = '11.222.333/0001-81';

  it('digitando no fim, o cursor acompanha a máscara', () => {
    // "11.22" + "2" → "11.222", cursor no fim.
    expect(editCnpj('11.22', '11.222', 6)).toEqual({
      value: '11.222',
      caret: 6,
    });
    // O separador entra antes do caractere novo.
    expect(editCnpj('11', '112', 3)).toEqual({ value: '11.2', caret: 4 });
  });

  it('apagando um dígito no meio, o cursor fica no lugar', () => {
    // Backspace depois de "11.2": sai o "2" da posição 3.
    const raw = '11.22.333/0001-81';
    expect(editCnpj(full, raw, 3, 'backward')).toEqual({
      value: '11.223.330/0018-1',
      caret: 2,
    });
  });

  it('digitando no meio, o cursor fica depois do caractere novo', () => {
    // Cursor depois de "11.", digita "9".
    const raw = '11.9222.333/0001-81';
    expect(editCnpj(full, raw, 4)).toEqual({
      value: '11.922.233/3000-18',
      caret: 4,
    });
  });

  it('Backspace num separador apaga o dígito antes dele', () => {
    // Cursor logo depois do primeiro ".": o navegador apaga o ponto.
    const raw = '11222.333/0001-81';
    expect(editCnpj(full, raw, 2, 'backward')).toEqual({
      value: '12.223.330/0018-1',
      caret: 1,
    });
  });

  it('Delete num separador apaga o dígito depois dele', () => {
    // Cursor logo antes do primeiro ".": o navegador apaga o ponto.
    const raw = '11222.333/0001-81';
    expect(editCnpj(full, raw, 2, 'forward')).toEqual({
      value: '11.223.330/0018-1',
      caret: 2,
    });
  });

  it('colar um CNPJ com máscara deixa o cursor no fim', () => {
    expect(editCnpj('', full, full.length)).toEqual({
      value: full,
      caret: full.length,
    });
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
