import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearFlash, consumeFlash, peekFlash, setFlash } from './flash';

beforeEach(() => {
  clearFlash();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('flash', () => {
  it('só a página de destino vê o aviso', () => {
    setFlash('/empresas', 'Mérya foi cadastrada.');

    expect(peekFlash('/empresas')).toMatchObject({
      message: 'Mérya foi cadastrada.',
      tone: 'success',
    });
    expect(peekFlash('/usuarios')).toBeNull();
  });

  it('ler não consome; consumir tira o aviso', () => {
    setFlash('/empresas', 'Mérya foi cadastrada.', 'error');
    const flash = peekFlash('/empresas');
    expect(peekFlash('/empresas')).toEqual(flash);

    consumeFlash(flash!.id);

    expect(peekFlash('/empresas')).toBeNull();
  });

  it('consumir um aviso antigo não apaga o novo', () => {
    setFlash('/empresas', 'Alfa foi cadastrada.');
    const old = peekFlash('/empresas')!;
    setFlash('/empresas', 'Bravo foi cadastrada.');

    consumeFlash(old.id);

    expect(peekFlash('/empresas')?.message).toBe('Bravo foi cadastrada.');
  });

  it('vence depois de alguns segundos', () => {
    setFlash('/empresas', 'Mérya foi cadastrada.');

    vi.advanceTimersByTime(6_000);

    expect(peekFlash('/empresas')).toBeNull();
  });
});
