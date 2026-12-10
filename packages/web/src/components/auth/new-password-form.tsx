'use client';

import '@/lib/validation';
import { zodResolver } from '@hookform/resolvers/zod';
import { MIN_PASSWORD_LENGTH, resetPasswordRequestSchema } from '@rh/contracts';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { errorMessage } from '@/lib/errors';

// A regra da senha nova é a do contrato (a mesma do reset e do primeiro
// acesso); a confirmação só existe na tela.
const newPasswordSchema = z
  .object({
    password: resetPasswordRequestSchema.shape.password,
    confirmation: z.string(),
  })
  .refine((values) => values.password === values.confirmation, {
    path: ['confirmation'],
    message: 'As senhas não conferem.',
  });

type NewPasswordValues = z.infer<typeof newPasswordSchema>;

export interface NewPasswordFormProps {
  submitLabel: string;
  /** Grava a senha. Um erro lançado aparece acima do formulário. */
  onSubmit: (password: string) => Promise<void>;
}

/** Senha nova com confirmação: reset de senha e primeiro acesso. */
export function NewPasswordForm({
  submitLabel,
  onSubmit,
}: NewPasswordFormProps) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<NewPasswordValues>({
    resolver: zodResolver(newPasswordSchema),
    defaultValues: { password: '', confirmation: '' },
  });

  async function submit({ password }: NewPasswordValues) {
    try {
      await onSubmit(password);
    } catch (error) {
      setError('root.server', { message: errorMessage(error) });
    }
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit(submit)}
      className="flex flex-col gap-4"
    >
      {errors.root?.server && (
        <Alert tone="error">{errors.root.server.message}</Alert>
      )}
      <TextField
        label="Nova senha"
        type="password"
        autoComplete="new-password"
        hint={`Pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`}
        error={errors.password?.message}
        {...register('password')}
      />
      <TextField
        label="Confirme a nova senha"
        type="password"
        autoComplete="new-password"
        error={errors.confirmation?.message}
        {...register('confirmation')}
      />
      <Button type="submit" loading={isSubmitting}>
        {submitLabel}
      </Button>
    </form>
  );
}
