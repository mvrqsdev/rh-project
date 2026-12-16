// CNPJ no web: a máscara do campo e a conferência dos dígitos verificadores,
// com o mesmo cálculo do value object `Cnpj` do server. Aceita o numérico e o
// alfanumérico que a Receita emite desde julho de 2026: 12 caracteres de
// letras e números, mais 2 dígitos verificadores numéricos.

const FIRST_DIGIT_WEIGHTS = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const SECOND_DIGIT_WEIGHTS = [6, ...FIRST_DIGIT_WEIGHTS];

/**
 * A máscara enquanto se digita: `12abc34501de35` → `12.ABC.345/01DE-35`.
 * Descarta o que não é letra ou número e corta no 14º caractere, então colar
 * um CNPJ com máscara também funciona.
 */
export function formatCnpj(value: string): string {
  const chars = value
    .replace(/[^0-9a-z]/gi, '')
    .toUpperCase()
    .slice(0, 14);
  const parts = [
    chars.slice(0, 2),
    chars.slice(2, 5),
    chars.slice(5, 8),
    chars.slice(8, 12),
    chars.slice(12, 14),
  ];
  const separators = ['', '.', '.', '/', '-'];

  return parts
    .map((part, index) => (part ? `${separators[index]}${part}` : ''))
    .join('');
}

const nonAlphanumeric = /[^0-9a-z]/gi;
const isAlphanumeric = (char: string) => /[0-9a-z]/i.test(char);

/**
 * Uma edição no campo com máscara: o valor novo e onde o cursor fica. O
 * cursor continua depois do mesmo caractere (letra ou número) em que estava,
 * para corrigir um dígito no meio do CNPJ sem ele pular para o fim. Apagar um
 * separador (`.`, `/`, `-`) apaga o caractere ao lado, como se o separador
 * não existisse.
 *
 * @param previous o valor antes da edição (já mascarado)
 * @param raw o valor que o navegador tem depois da edição
 * @param caret a posição do cursor em `raw`
 * @param deleting a direção, quando a edição foi Backspace ou Delete
 */
export function editCnpj(
  previous: string,
  raw: string,
  caret: number,
  deleting: 'backward' | 'forward' | null = null,
): { value: string; caret: number } {
  let text = raw;
  let position = caret;
  const onlySeparatorRemoved =
    deleting !== null &&
    raw.length < previous.length &&
    raw.replace(nonAlphanumeric, '') === previous.replace(nonAlphanumeric, '');

  if (onlySeparatorRemoved && deleting === 'backward') {
    let index = position - 1;
    while (index >= 0 && !isAlphanumeric(text[index])) index--;
    if (index >= 0) {
      text = text.slice(0, index) + text.slice(index + 1);
      position = index;
    }
  } else if (onlySeparatorRemoved && deleting === 'forward') {
    let index = position;
    while (index < text.length && !isAlphanumeric(text[index])) index++;
    if (index < text.length) {
      text = text.slice(0, index) + text.slice(index + 1);
    }
  }

  const charsBefore = text
    .slice(0, position)
    .replace(nonAlphanumeric, '').length;
  const value = formatCnpj(text);
  return { value, caret: caretAfterChars(value, charsBefore) };
}

/** A posição logo depois do n-ésimo caractere que não é separador. */
function caretAfterChars(value: string, count: number): number {
  if (count <= 0) return 0;
  let seen = 0;
  for (let index = 0; index < value.length; index++) {
    if (isAlphanumeric(value[index])) seen++;
    if (seen === count) return index + 1;
  }
  return value.length;
}

/**
 * Como o server guarda: sem a pontuação da máscara e espaços, em maiúsculas
 * (`12.abc.345/01de-35` → `12ABC34501DE35`).
 */
export function normalizeCnpj(value: string): string {
  return value.replace(/[.\-/\s]/g, '').toUpperCase();
}

/** Confere o formato e os dígitos verificadores (módulo 11), como o server. */
export function isValidCnpj(value: string): boolean {
  const cnpj = normalizeCnpj(value);
  if (!/^[0-9A-Z]{12}[0-9]{2}$/.test(cnpj)) return false;
  // Todos os caracteres iguais passa no cálculo, mas não é CNPJ.
  if (/^(.)\1{13}$/.test(cnpj)) return false;

  const base = cnpj.slice(0, 12);
  const first = checkDigit(base, FIRST_DIGIT_WEIGHTS);
  const second = checkDigit(base + first, SECOND_DIGIT_WEIGHTS);
  return cnpj.slice(12) === `${first}${second}`;
}

// Cada caractere vale o código ASCII menos 48: '0' a '9' valem 0 a 9, 'A'
// vale 17.
function checkDigit(chars: string, weights: number[]): number {
  const sum = [...chars].reduce(
    (total, char, index) => total + (char.charCodeAt(0) - 48) * weights[index],
    0,
  );
  const remainder = sum % 11;
  return remainder < 2 ? 0 : 11 - remainder;
}
