export function Spinner({ label = 'Carregando…' }: { label?: string }) {
  return (
    <div
      role="status"
      className="flex items-center gap-2 text-sm text-zinc-500"
    >
      <span
        aria-hidden
        className="size-5 animate-spin rounded-full border-2 border-zinc-300 border-t-brand-600"
      />
      {label}
    </div>
  );
}
