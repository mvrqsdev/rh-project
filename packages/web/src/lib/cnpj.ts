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

/**
 * Confere o formato e os dígitos verificadores (módulo 11). Como o server,
 * ignora só a pontuação da máscara e espaços.
 */
export function isValidCnpj(value: string): boolean {
  const cnpj = value.replace(/[.\-/\s]/g, '').toUpperCase();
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
