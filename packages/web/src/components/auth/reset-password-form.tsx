'use client';

import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { resetPassword, signOut } from '@/lib/api/auth';
import { ApiError } from '@/lib/api/client';
import { NewPasswordForm } from './new-password-form';

const INVALID_LINK =
  'Este link é inválido, expirou ou já foi usado. Peça um novo em "Esqueci minha senha".';

type State =
  { step: 'form' } | { step: 'done' } | { step: 'invalid'; message: string };

/** Página do link do e-mail de reset (`/redefinir-senha?token=…`). */
export function ResetPasswordForm() {
  const token = useSearchParams().get('token');
  const queryClient = useQueryClient();
  const [state, setState] = useState<State>(
    token ? { step: 'form' } : { step: 'invalid', message: INVALID_LINK },
  );

  async function submit(password: string) {
    try {
      await resetPassword({ token: token!, password });
      // O reset encerra todas as sessões do usuário, inclusive a deste
      // navegador, se houver: apaga o cookie, senão o proxy mandaria o login
      // de volta para o início. Tira também o token da URL e do histórico.
      await signOut().catch(() => {});
      queryClient.clear();
      window.history.replaceState(null, '', '/redefinir-senha');
      setState({ step: 'done' });
    } catch (error) {
      // 400: link inválido, expirado ou já usado. Outros erros (rede, 429)
      // ficam no formulário, para tentar de novo.
      if (error instanceof ApiError && error.status === 400) {
        setState({ step: 'invalid', message: error.message || INVALID_LINK });
        return;
      }
      throw error;
    }
  }

  if (state.step === 'done') {
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="success">
          Senha alterada. Entre com a senha nova. Por segurança, todas as
          sessões abertas com a senha antiga foram encerradas.
        </Alert>
        <Link
          href="/login"
          className="text-center text-sm text-brand-700 hover:underline"
        >
          Ir para o login
        </Link>
      </div>
    );
  }

  if (state.step === 'invalid') {
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="error">{state.message}</Alert>
        <Link
          href="/esqueci-senha"
          className="text-center text-sm text-brand-700 hover:underline"
        >
          Pedir um novo link
        </Link>
      </div>
    );
  }

  return <NewPasswordForm submitLabel="Salvar senha" onSubmit={submit} />;
}
