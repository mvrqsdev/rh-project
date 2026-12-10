import { randomInt } from 'node:crypto';

const FIRST_DIGIT_WEIGHTS = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const SECOND_DIGIT_WEIGHTS = [6, ...FIRST_DIGIT_WEIGHTS];
const ALPHANUMERIC = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/**
 * Um CNPJ válido e aleatório, sem pontuação: numérico por padrão, ou
 * alfanumérico. Calcula os dígitos por conta própria (e não pelo `Cnpj` do
 * domínio), para os testes conferirem o value object contra outra conta.
 */
export function makeCnpj({
  alphanumeric = false,
}: { alphanumeric?: boolean } = {}): string {
  const alphabet = alphanumeric ? ALPHANUMERIC : ALPHANUMERIC.slice(0, 10);
  let base = '';
  for (let i = 0; i < 12; i++) {
    base += alphabet[randomInt(alphabet.length)];
  }

  const first = checkDigit(base, FIRST_DIGIT_WEIGHTS);
  const second = checkDigit(`${base}${first}`, SECOND_DIGIT_WEIGHTS);

  return `${base}${first}${second}`;
}

function checkDigit(chars: string, weights: number[]): number {
  let sum = 0;
  for (let i = 0; i < chars.length; i++) {
    sum += (chars.charCodeAt(i) - 48) * weights[i];
  }
  const remainder = sum % 11;

  return remainder < 2 ? 0 : 11 - remainder;
}
