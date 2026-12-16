'use client';

import { COMPANY_LOGO_CONTENT_TYPES } from '@rh/contracts';
import { useEffect, useId, useRef, useState } from 'react';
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
  // A URL local do preview, criada na escolha e liberada na troca e ao sair.
  const [preview, setPreview] = useState<{ file: File; url: string } | null>(
    null,
  );
  const previewUrl = useRef<string | null>(null);

  useEffect(
    () => () => {
      if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    },
    [],
  );

  function pick(file: File | null) {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = null;
    setPreview(null);
    if (file && isImage(file)) {
      const url = URL.createObjectURL(file);
      previewUrl.current = url;
      setPreview({ file, url });
    }
    if (!file && input.current) input.current.value = '';
    onChange(file);
  }

  // O preview vale enquanto o arquivo dele é o escolhido no formulário.
  const shown =
    value && preview?.file === value ? preview.url : value ? null : currentUrl;

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={inputId} className="text-sm font-medium text-zinc-800">
        Logo
      </label>
      <div className="flex items-center gap-4">
        <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-md border border-zinc-200 bg-zinc-50">
          {shown ? (
            // URL local (blob:) ou assinada do storage: o otimizador de
            // imagens do Next não ajuda aqui.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={shown}
              alt={value ? 'Preview da nova logo' : 'Logo atual'}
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
