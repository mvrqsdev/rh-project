export function CompanyStatusBadge({ isActive }: { isActive: boolean }) {
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset ${
        isActive
          ? 'bg-emerald-50 text-emerald-800 ring-emerald-200'
          : 'bg-zinc-100 text-zinc-600 ring-zinc-200'
      }`}
    >
      {isActive ? 'Ativa' : 'Inativa'}
    </span>
  );
}
