'use client';

import { COMPANY_LOGO_CONTENT_TYPES } from '@rh/contracts';
import { useCallback, useEffect, useId, useRef } from 'react';
import { Button } from '@/components/ui/button';

const ACCEPT = COMPANY_LOGO_CONTENT_TYPES.join(',');

function isImage(file: File): boolean {
  return (COMPANY_LOGO_CONTENT_TYPES as readonly string[]).includes(file.type);
}

export interface LogoFieldProps {
  /** A logo atual (URL assinada do server), ou null sem logo. */
  currentUrl: string | null;
  /** O arquivo escolhido, que vai ao salvar. */
  value: File | null;
  onChange: (file: File | null) => void;
  error?: string;
}

/**
 * Escolha da logo com preview. O arquivo só vai ao server quando o formulário
 * é salvo; até lá, "Desfazer" volta para a logo atual.
 */
export function LogoField({
  currentUrl,
  value,
  onChange,
  error,
}: LogoFieldProps) {
  const inputId = useId();
  const messageId = `${inputId}-message`;
  const input = useRef<HTMLInputElement>(null);

  // A URL local do preview nasce com a <img> e é liberada quando ela sai: na
  // troca de arquivo, ao sair da página e quando o Next a esconde
  // (<Activity>). Quando a página volta, o ref roda de novo e cria outra.
  const preview = useCallback(
    (img: HTMLImageElement | null) => {
      if (!img || !value) return;
      const url = URL.createObjectURL(value);
      img.src = url;
      return () => URL.revokeObjectURL(url);
    },
    [value],
  );

  // O formulário zerou a logo (ex.: depois de salvar): o campo de arquivo
  // também esquece o arquivo escolhido.
  useEffect(() => {
    if (!value && input.current) input.current.value = '';
  }, [value]);

  const pick = (file: File | null) => onChange(file);

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={inputId} className="text-sm font-medium text-zinc-800">
        Logo
      </label>
      <div className="flex items-center gap-4">
        <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-md border border-zinc-200 bg-zinc-50">
          {/* URL local (blob:) ou assinada do storage: o otimizador de
              imagens do Next não ajuda aqui. */}
          {value && isImage(value) ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              ref={preview}
              alt="Preview da nova logo"
              className="size-full object-contain"
            />
          ) : !value && currentUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={currentUrl}
              alt="Logo atual"
              className="size-full object-contain"
            />
          ) : (
            <span className="text-xs text-zinc-400">
              {value ? 'Sem preview' : 'Sem logo'}
            </span>
          )}
        </div>
        <div className="flex flex-col items-start gap-2">
          <input
            ref={input}
            id={inputId}
            type="file"
            accept={ACCEPT}
            aria-invalid={error ? true : undefined}
            aria-describedby={messageId}
            onChange={(event) => pick(event.target.files?.[0] ?? null)}
            className="text-sm text-zinc-700 file:mr-3 file:rounded-md file:border file:border-zinc-300 file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-zinc-800 hover:file:bg-zinc-50"
          />
          {value && (
            <Button variant="ghost" onClick={() => pick(null)}>
              Desfazer
            </Button>
          )}
        </div>
      </div>
      <p
        id={messageId}
        className={`text-xs ${error ? 'text-red-600' : 'text-zinc-500'}`}
      >
        {error ??
          (value
            ? `${value.name} será enviada ao salvar.`
            : 'PNG, JPG ou WebP, até 2 MB.')}
      </p>
    </div>
  );
}
