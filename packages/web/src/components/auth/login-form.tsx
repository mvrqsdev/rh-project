'use client';

import '@/lib/validation';
import { zodResolver } from '@hookform/resolvers/zod';
import { type SignInRequest, signInRequestSchema } from '@rh/contracts';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { signIn } from '@/lib/api/auth';
import { safeNextPath } from '@/lib/auth/next-path';
import { SESSION_QUERY_KEY } from '@/lib/auth/session';
import { errorMessage } from '@/lib/errors';

export function LoginForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  // Entre o login e a próxima página, o botão continua ocupado.
  const [redirecting, setRedirecting] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SignInRequest>({
    resolver: zodResolver(signInRequestSchema),
    defaultValues: { email: '', password: '' },
  });

  async function onSubmit(values: SignInRequest) {
    try {
      const user = await signIn(values);
      queryClient.setQueryData(SESSION_QUERY_KEY, user);
      setRedirecting(true);
      // O `?next=` é lido só aqui, sem o useSearchParams: assim a página é
      // estática e o formulário já vem no HTML.
      const next = new URLSearchParams(window.location.search).get('next');
      router.replace(safeNextPath(next));
    } catch (error) {
      // 401 traz a mesma mensagem para e-mail sem conta, senha errada e
      // usuário inativo.
      setError('root.server', { message: errorMessage(error) });
    }
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit(onSubmit)}
      className="flex flex-col gap-4"
    >
      {errors.root?.server && (
        <Alert tone="error">{errors.root.server.message}</Alert>
      )}
      <TextField
        label="E-mail"
        type="email"
        autoComplete="email"
        error={errors.email?.message}
        {...register('email', { setValueAs: (value: string) => value.trim() })}
      />
      <TextField
        label="Senha"
        type="password"
        autoComplete="current-password"
        error={errors.password?.message}
        {...register('password')}
      />
      <Button type="submit" loading={isSubmitting || redirecting}>
        Entrar
      </Button>
      <Link
        href="/esqueci-senha"
        className="text-center text-sm text-brand-700 hover:underline"
      >
        Esqueci minha senha
      </Link>
    </form>
  );
}
