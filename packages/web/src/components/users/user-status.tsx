import type { UserStatus } from '@rh/contracts';

export const USER_STATUS_LABELS: Record<UserStatus, string> = {
  pending: 'Aguardando primeiro acesso',
  active: 'Ativo',
  inactive: 'Inativo',
};

const STYLES: Record<UserStatus, string> = {
  pending: 'bg-amber-50 text-amber-800 ring-amber-200',
  active: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  inactive: 'bg-zinc-100 text-zinc-600 ring-zinc-200',
};

export function UserStatusBadge({ status }: { status: UserStatus }) {
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset ${STYLES[status]}`}
    >
      {USER_STATUS_LABELS[status]}
    </span>
  );
}
