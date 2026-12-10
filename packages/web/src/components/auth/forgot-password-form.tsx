'use client';

import '@/lib/validation';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  type ForgotPasswordRequest,
  forgotPasswordRequestSchema,
} from '@rh/contracts';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { requestPasswordReset } from '@/lib/api/auth';
import { errorMessage } from '@/lib/errors';

export function ForgotPasswordForm() {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting, isSubmitSuccessful },
  } = useForm<ForgotPasswordRequest>({
    resolver: zodResolver(forgotPasswordRequestSchema),
    defaultValues: { email: '' },
  });

  async function onSubmit(values: ForgotPasswordRequest) {
    try {
      await requestPasswordReset(values);
    } catch (error) {
      setError('root.server', { message: errorMessage(error) });
    }
  }

  if (isSubmitSuccessful && !errors.root) {
    // O server responde igual exista o e-mail ou não: a mensagem também.
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="success">
          Se o e-mail estiver cadastrado, você vai receber um link para definir
          uma nova senha. O link vale por 1 hora.
        </Alert>
        <Link
          href="/login"
          className="text-center text-sm text-brand-700 hover:underline"
        >
          Voltar para o login
        </Link>
      </div>
    );
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit(onSubmit)}
      className="flex flex-col gap-4"
    >
      <p className="text-sm text-zinc-600">
        Informe o seu e-mail. Enviaremos um link para você definir uma nova
        senha.
      </p>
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
      <Button type="submit" loading={isSubmitting}>
        Enviar link
      </Button>
      <Link
        href="/login"
        className="text-center text-sm text-brand-700 hover:underline"
      >
        Voltar para o login
      </Link>
    </form>
  );
}
