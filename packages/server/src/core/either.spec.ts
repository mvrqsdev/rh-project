import { left, right, type Either } from './either';

function divide(a: number, b: number): Either<string, number> {
  if (b === 0) return left('divisão por zero');
  return right(a / b);
}

describe('Either', () => {
  it('right representa sucesso', () => {
    const result = divide(10, 2);

    expect(result.isRight()).toBe(true);
    expect(result.isLeft()).toBe(false);
    expect(result.value).toBe(5);
  });

  it('left representa falha', () => {
    const result = divide(10, 0);

    expect(result.isLeft()).toBe(true);
    expect(result.isRight()).toBe(false);
    expect(result.value).toBe('divisão por zero');
  });

  it('isRight() estreita o tipo do value', () => {
    const result = divide(9, 3);

    if (!result.isRight()) throw new Error('esperava right');
    const value: number = result.value;
    expect(value).toBe(3);
  });
});
