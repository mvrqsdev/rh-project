'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { consumeFlash, type Flash, peekFlash } from './flash';

export interface Notice {
  message: string;
  tone: Flash['tone'];
  /** Presente quando o aviso veio de `setFlash`. */
  id?: number;
}

/**
 * O aviso de uma página: começa pelo `setFlash` deixado para `path` e pode
 * ser trocado pela própria página (ex.: depois de uma ação).
 *
 * Com o Cache Components, o Next esconde a página ao sair e a mostra de novo
 * com o estado antigo (`<Activity>`). Por isso o aviso recomeça a cada
 * navegação nova até a página (`bfcacheId` muda em push e replace, não em
 * voltar/avançar nem quando só a query string muda): sem isso, a lista
 * mostraria o aviso da visita anterior em vez do novo.
 */
export function usePageNotice(path: string) {
  const { bfcacheId } = useRouter();
  const [state, setState] = useState(() => ({
    nav: bfcacheId,
    notice: peekFlash(path) as Notice | null,
  }));

  let { notice } = state;
  if (state.nav !== bfcacheId) {
    notice = peekFlash(path);
    setState({ nav: bfcacheId, notice });
  }

  useEffect(() => {
    if (notice?.id !== undefined) consumeFlash(notice.id);
  }, [notice]);

  const setNotice = useCallback(
    (next: Notice | null) =>
      setState((current) => ({ ...current, notice: next })),
    [],
  );

  return [notice, setNotice] as const;
}
