import { describe, expect, it } from 'vitest';
import { safeNextPath } from './next-path';

describe('safeNextPath', () => {
  it.each([
    ['/usuarios', '/usuarios'],
    ['/usuarios?page=2#topo', '/usuarios?page=2#topo'],
    ['/empresas/../usuarios', '/usuarios'],
  ])('aceita o caminho %s', (next, expected) => {
    expect(safeNextPath(next)).toBe(expected);
  });

  it.each([
    [null],
    [''],
    ['usuarios'],
    ['//evil.com'],
    ['/\\evil.com'],
    ['https://evil.com'],
    ['/login?next=/x'],
    ['/api/auth/me'],
  ])('troca %s pelo início', (next) => {
    expect(safeNextPath(next)).toBe('/');
  });
});
