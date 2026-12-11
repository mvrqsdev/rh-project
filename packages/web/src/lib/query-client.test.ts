import { describe, expect, it } from 'vitest';
import { ApiError } from './api/client';
import { shouldRetry } from './query-client';

describe('shouldRetry', () => {
  it('não repete erros 4xx', () => {
    expect(shouldRetry(0, new ApiError(404, 'x'))).toBe(false);
    expect(shouldRetry(0, new ApiError(401, 'x'))).toBe(false);
  });

  it('repete falha de rede e do server até 2 vezes', () => {
    expect(shouldRetry(0, new ApiError(0, 'x'))).toBe(true);
    expect(shouldRetry(1, new ApiError(503, 'x'))).toBe(true);
    expect(shouldRetry(2, new ApiError(503, 'x'))).toBe(false);
  });
});
