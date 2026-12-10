import { type ComponentProps, useId } from 'react';

export interface TextFieldProps extends ComponentProps<'input'> {
  label: string;
  /** Mensagem de erro do campo (validação ou server). */
  error?: string;
  /** Orientação abaixo do campo, quando não há erro. */
  hint?: string;
}

export function TextField({
  label,
  error,
  hint,
  id,
  className = '',
  ...props
}: TextFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const messageId = `${inputId}-message`;
  const message = error ?? hint;

  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <label htmlFor={inputId} className="text-sm font-medium text-zinc-800">
        {label}
      </label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={message ? messageId : undefined}
        className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 shadow-xs outline-none placeholder:text-zinc-400 focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 aria-invalid:border-red-500 aria-invalid:focus:ring-red-500/20"
        {...props}
      />
      {message && (
        <p
          id={messageId}
          className={`text-xs ${error ? 'text-red-600' : 'text-zinc-500'}`}
        >
          {message}
        </p>
      )}
    </div>
  );
}
