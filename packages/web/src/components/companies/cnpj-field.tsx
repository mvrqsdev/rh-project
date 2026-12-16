'use client';

import { useLayoutEffect, useRef } from 'react';
import { TextField } from '@/components/ui/text-field';
import { editCnpj } from '@/lib/cnpj';

export interface CnpjFieldProps {
  name: string;
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  /** O ref do React Hook Form (`field.ref`), para focar o campo num erro. */
  ref: (element: HTMLInputElement | null) => void;
  error?: string;
}

/**
 * CNPJ com máscara enquanto se digita (numérico ou alfanumérico). O cursor
 * fica onde a pessoa está editando, em vez de pular para o fim a cada tecla.
 */
export function CnpjField({
  name,
  value,
  onChange,
  onBlur,
  ref,
  error,
}: CnpjFieldProps) {
  const input = useRef<HTMLInputElement | null>(null);
  const caret = useRef<number | null>(null);

  // Depois que o React grava o valor mascarado, devolve o cursor ao lugar.
  useLayoutEffect(() => {
    const element = input.current;
    if (caret.current === null || !element) return;
    if (element.ownerDocument.activeElement === element) {
      element.setSelectionRange(caret.current, caret.current);
    }
    caret.current = null;
  });

  return (
    <TextField
      label="CNPJ"
      autoComplete="off"
      placeholder="00.000.000/0000-00"
      hint="Numérico ou alfanumérico, com ou sem pontuação."
      error={error}
      name={name}
      value={value}
      onBlur={onBlur}
      ref={(element: HTMLInputElement | null) => {
        input.current = element;
        ref(element);
      }}
      onChange={(event) => {
        const element = event.currentTarget;
        const { inputType } = event.nativeEvent as InputEvent;
        const edit = editCnpj(
          value,
          element.value,
          element.selectionStart ?? element.value.length,
          inputType === 'deleteContentBackward'
            ? 'backward'
            : inputType === 'deleteContentForward'
              ? 'forward'
              : null,
        );
        caret.current = edit.caret;
        onChange(edit.value);
      }}
    />
  );
}
