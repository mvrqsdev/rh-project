import { isDeepStrictEqual } from 'node:util';

// Value object: não tem identidade. Dois value objects são iguais quando todas
// as propriedades são iguais (comparação profunda, inclusive arrays e datas).
export abstract class ValueObject<Props> {
  protected props: Props;

  protected constructor(props: Props) {
    this.props = props;
  }

  equals(vo: ValueObject<unknown>): boolean {
    if (vo === this) return true;
    if (vo.constructor !== this.constructor) return false;
    return isDeepStrictEqual(vo.props, this.props);
  }
}
