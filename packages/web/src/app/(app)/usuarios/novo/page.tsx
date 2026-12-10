import type { Metadata } from 'next';
import { RequireAdmin } from '@/components/layout/require-admin';
import { UserForm } from '@/components/users/user-form';

export const metadata: Metadata = { title: 'Novo usuário' };

export default function NewUserPage() {
  return (
    <RequireAdmin>
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="text-2xl font-semibold text-zinc-900">Novo usuário</h1>
          <p className="mt-1 text-sm text-zinc-600">
            O usuário recebe por e-mail um link para definir a senha, válido por
            48 horas.
          </p>
        </div>
        <UserForm />
      </div>
    </RequireAdmin>
  );
}
