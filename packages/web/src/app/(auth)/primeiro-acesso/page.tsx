import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FirstAccessForm } from '@/components/auth/first-access-form';
import { Spinner } from '@/components/ui/spinner';

export const metadata: Metadata = { title: 'Primeiro acesso' };

// Aberta pelo link do e-mail de cadastro: `/primeiro-acesso?token=…` (o
// server monta o link com `WEB_URL`).
export default function FirstAccessPage() {
  return (
    <>
      <h1 className="mb-6 text-xl font-semibold text-zinc-900">
        Primeiro acesso
      </h1>
      {/* O formulário lê o `?token=` da URL. */}
      <Suspense fallback={<Spinner />}>
        <FirstAccessForm />
      </Suspense>
    </>
  );
}
