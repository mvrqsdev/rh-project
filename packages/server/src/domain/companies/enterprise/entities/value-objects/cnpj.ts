import { type Either, left, right } from '../../../../../core/either';
import { ValueObject } from '../../../../../core/entities/value-object';
import { InvalidCnpjError } from '../../errors/invalid-cnpj-error';

const FIRST_DIGIT_WEIGHTS = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const SECOND_DIGIT_WEIGHTS = [6, ...FIRST_DIGIT_WEIGHTS];

// CNPJ da empresa, guardado sem pontuação e em maiúsculas.
//
// Aceita o CNPJ numérico e o alfanumérico que a Receita Federal emite desde
// julho de 2026 (IN RFB 2.229/2024): 12 caracteres de letras e números, mais
// 2 dígitos verificadores numéricos. O cálculo é o mesmo módulo 11 nos dois:
// cada caractere vale o código ASCII menos 48 ('0' a '9' valem 0 a 9, 'A'
// vale 17), o que mantém os CNPJs numéricos válidos como eram.
export class Cnpj extends ValueObject<{ value: string }> {
  get value(): string {
    return this.props.value;
  }

  /** `12.ABC.345/01DE-35` ou `12ABC34501DE35` → `Cnpj`, ou o erro. */
  static create(raw: string): Either<InvalidCnpjError, Cnpj> {
    const value = raw.replace(/[.\-/\s]/g, '').toUpperCase();

    if (!/^[0-9A-Z]{12}[0-9]{2}$/.test(value)) {
      return left(new InvalidCnpjError(raw));
    }
    // Todos os caracteres iguais passa no cálculo, mas não é CNPJ.
    if (/^(.)\1{13}$/.test(value)) {
      return left(new InvalidCnpjError(raw));
    }

    const base = value.slice(0, 12);
    const first = checkDigit(base, FIRST_DIGIT_WEIGHTS);
    const second = checkDigit(base + first, SECOND_DIGIT_WEIGHTS);
    if (value.slice(12) !== `${first}${second}`) {
      return left(new InvalidCnpjError(raw));
    }

    return right(new Cnpj({ value }));
  }

  /** Para valores que já vieram validados do banco. */
  static fromTrusted(value: string): Cnpj {
    return new Cnpj({ value });
  }

  /** `12.345.678/0001-95`. */
  get formatted(): string {
    return this.value.replace(
      /^(.{2})(.{3})(.{3})(.{4})(.{2})$/,
      '$1.$2.$3/$4-$5',
    );
  }
}

function checkDigit(chars: string, weights: number[]): number {
  const sum = [...chars].reduce(
    (total, char, index) => total + (char.charCodeAt(0) - 48) * weights[index],
    0,
  );
  const remainder = sum % 11;

  return remainder < 2 ? 0 : 11 - remainder;
}
