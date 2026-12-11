import type { ReactNode } from 'react';

const TONES = {
  error: 'border-red-200 bg-red-50 text-red-800',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  info: 'border-zinc-200 bg-zinc-50 text-zinc-700',
} as const;

export interface AlertProps {
  tone?: keyof typeof TONES;
  children: ReactNode;
}

/** Aviso em destaque. Erros são anunciados na hora pelos leitores de tela. */
export function Alert({ tone = 'info', children }: AlertProps) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`rounded-md border px-3 py-2 text-sm ${TONES[tone]}`}
    >
      {children}
    </div>
  );
}
