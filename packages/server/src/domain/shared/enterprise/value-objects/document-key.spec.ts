import { DocumentKey, MAX_DOCUMENT_KEY_LENGTH } from './document-key';
import { InvalidDocumentKeyError } from '../errors/invalid-document-key-error';

describe('DocumentKey', () => {
  it.each([
    'rg',
    'diploma_medicina',
    'carteira-trabalho',
    'certidao_2',
    'x'.repeat(MAX_DOCUMENT_KEY_LENGTH),
  ])('aceita %s', (raw) => {
    const result = DocumentKey.create(raw);

    expect(result.isRight()).toBe(true);
    expect(result.value).toEqual(DocumentKey.fromTrusted(raw));
  });

  it.each([
    ['vazia', ''],
    ['com maiúscula', 'Rg'],
    ['com espaço', 'carteira trabalho'],
    ['com espaço nas pontas', ' rg'],
    ['com acento', 'certidão'],
    ['com ponto', 'rg.frente'],
    ['longa demais', 'x'.repeat(MAX_DOCUMENT_KEY_LENGTH + 1)],
  ])('recusa %s', (_, raw) => {
    const result = DocumentKey.create(raw);

    expect(result.isLeft()).toBe(true);
    expect(result.value).toBeInstanceOf(InvalidDocumentKeyError);
  });

  it('duas chaves com o mesmo valor são iguais', () => {
    expect(
      DocumentKey.fromTrusted('rg').equals(DocumentKey.fromTrusted('rg')),
    ).toBe(true);
  });
});
