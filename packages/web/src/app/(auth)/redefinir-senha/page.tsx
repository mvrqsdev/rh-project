import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Spinner } from '@/components/ui/spinner';
import { ResetPasswordForm } from '@/components/auth/reset-password-form';

export const metadata: Metadata = { title: 'Definir nova senha' };

// Aberta pelo link do e-mail de reset: `/redefinir-senha?token=…` (o server
// monta o link com `WEB_URL`).
export default function ResetPasswordPage() {
  return (
    <>
      <h1 className="mb-6 text-xl font-semibold text-zinc-900">
        Definir nova senha
      </h1>
      {/* O formulário lê o `?token=` da URL. */}
      <Suspense fallback={<Spinner />}>
        <ResetPasswordForm />
      </Suspense>
    </>
  );
}
