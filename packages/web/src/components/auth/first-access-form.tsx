'use client';

import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Spinner } from '@/components/ui/spinner';
import { ApiError } from '@/lib/api/client';
import { completeFirstAccess } from '@/lib/api/users';
import { SESSION_QUERY_KEY } from '@/lib/auth/session';
import { NewPasswordForm } from './new-password-form';

const INVALID_LINK =
  'Este link expirou, já foi usado ou foi substituído por um mais novo. Peça à TI que reenvie o seu primeiro acesso.';

/**
 * Página do link do e-mail de cadastro (`/primeiro-acesso?token=…`): a
 * pessoa define a senha e já entra no sistema.
 */
export function FirstAccessForm() {
  const token = useSearchParams().get('token');
  const router = useRouter();
  const queryClient = useQueryClient();
  const [invalid, setInvalid] = useState(!token);
  // Senha definida: troca o formulário pelo "Entrando…", para um segundo
  // clique não reenviar o link já gasto (400) enquanto o início carrega.
  const [entering, setEntering] = useState(false);

  async function submit(password: string) {
    try {
      const user = await completeFirstAccess({ token: token!, password });
      setEntering(true);
      // Outra pessoa pode ter estado logada neste navegador: nada do cache
      // dela fica para o usuário novo.
      queryClient.clear();
      queryClient.setQueryData(SESSION_QUERY_KEY, user);
      router.replace('/');
    } catch (error) {
      // 400: link inválido, expirado, já usado ou substituído por um reenvio.
      if (error instanceof ApiError && error.status === 400) {
        setInvalid(true);
        return;
      }
      throw error;
    }
  }

  if (entering) return <Spinner label="Entrando…" />;

  if (invalid) {
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="error">{INVALID_LINK}</Alert>
        <Link
          href="/login"
          className="text-center text-sm text-brand-700 hover:underline"
        >
          Já definiu a senha? Entrar
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-zinc-600">
        Defina a sua senha para entrar no sistema.
      </p>
      <NewPasswordForm submitLabel="Definir senha e entrar" onSubmit={submit} />
    </div>
  );
}
