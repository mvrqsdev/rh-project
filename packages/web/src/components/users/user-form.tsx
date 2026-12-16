'use client';

import '@/lib/validation';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  type UserDTO,
  type UserRequest,
  userRequestSchema,
} from '@rh/contracts';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLayoutEffect, useRef, useState } from 'react';
import { Controller, type UseFormSetError, useForm } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { TextField } from '@/components/ui/text-field';
import { ApiError } from '@/lib/api/client';
import { createUser, updateUser } from '@/lib/api/users';
import { SESSION_QUERY_KEY, useSessionUser } from '@/lib/auth/session';
import { errorMessage } from '@/lib/errors';
import { setFlash } from '@/lib/flash';
import { useAllCompanies } from '@/lib/companies/queries';
import { USERS_KEY } from '@/lib/users/queries';
import { CompanyPicker } from './company-picker';

/**
 * Leva o erro do server ao campo dele: e-mail repetido (409), empresa
 * inativa ou inexistente e nome inválido (400), o admin tirando o próprio
 * perfil (403). O resto aparece acima do formulário.
 */
export function applyUserError(
  error: unknown,
  setError: UseFormSetError<UserRequest>,
): void {
  const message = errorMessage(error);
  if (error instanceof ApiError) {
    if (error.status === 409 && /e-mail/i.test(message)) {
      return setError('email', { message }, { shouldFocus: true });
    }
    if (error.status === 400 && /empresa/i.test(message)) {
      return setError('companyIds', { message });
    }
    if (error.status === 400 && /nome/i.test(message)) {
      return setError('name', { message }, { shouldFocus: true });
    }
    // Só o 403 do próprio perfil é deste campo; o do guard ("Apenas
    // administradores.", perfil tirado por outro admin) vai para o topo.
    if (error.status === 403 && /próprio perfil/i.test(message)) {
      return setError('isAdmin', { message });
    }
  }
  setError('root.server', { message });
}

export interface UserFormProps {
  /** Sem usuário: cadastro. */
  user?: UserDTO;
}

export function UserForm({ user }: UserFormProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: me } = useSessionUser();
  const companies = useAllCompanies();
  const isMe = user !== undefined && user.id === me?.id;
  // O admin não tira o próprio perfil de administrador (o server recusa: 403).
  const lockAdmin = isMe && user.isAdmin;
  // Entre salvar e a lista abrir, o botão continua ocupado (sem segundo envio).
  const [redirecting, setRedirecting] = useState(false);
  // Os valores com que o formulário recomeça depois de salvar e sair.
  const restart = useRef<UserRequest | null>(null);

  const {
    register,
    control,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<UserRequest>({
    resolver: zodResolver(userRequestSchema),
    defaultValues: {
      name: user?.name ?? '',
      email: user?.email ?? '',
      isAdmin: user?.isAdmin ?? false,
      companyIds: user?.companies.map((company) => company.id) ?? [],
    },
  });

  // Com o Cache Components, o Next esconde a página ao sair e a mostra de
  // novo com o estado antigo (<Activity>). Depois de salvar, ao esconder, o
  // formulário recomeça: a próxima visita (ou o voltar do navegador) não abre
  // com o botão ocupado nem com os dados do envio anterior. Saindo sem
  // salvar, o rascunho fica.
  useLayoutEffect(
    () => () => {
      if (!restart.current) return;
      reset(restart.current);
      restart.current = null;
      setRedirecting(false);
    },
    [reset],
  );

  async function onSubmit(values: UserRequest) {
    try {
      const saved = user
        ? await updateUser(user.id, values)
        : await createUser(values);
      setRedirecting(true);
      // Marca como velhos sem buscar agora: a lista busca ao abrir, e o
      // detalhe na tela não recarrega o formulário no meio da navegação.
      await queryClient.invalidateQueries({
        queryKey: USERS_KEY,
        refetchType: 'none',
      });
      // O detalhe já fica com o que foi salvo: abrir a edição de novo não
      // começa do cache anterior.
      queryClient.setQueryData([...USERS_KEY, 'detail', saved.id], saved);
      if (isMe) {
        await queryClient.invalidateQueries({ queryKey: SESSION_QUERY_KEY });
      }
      setFlash(
        '/usuarios',
        user
          ? `Alterações em ${saved.name} salvas.`
          : `${saved.name} foi cadastrado. O link de primeiro acesso foi enviado para ${saved.email}.`,
      );
      restart.current = user
        ? {
            name: saved.name,
            email: saved.email,
            isAdmin: saved.isAdmin,
            companyIds: saved.companies.map((company) => company.id),
          }
        : { name: '', email: '', isAdmin: false, companyIds: [] };
      router.push('/usuarios');
    } catch (error) {
      setRedirecting(false);
      applyUserError(error, setError);
    }
  }

  return (
    <form
      noValidate
      // O handleSubmit no próprio evento: o onSubmit usa refs, que não podem
      // ser lidas no render.
      onSubmit={(event) => handleSubmit(onSubmit)(event)}
      className="flex max-w-xl flex-col gap-5"
    >
      {errors.root?.server && (
        <Alert tone="error">{errors.root.server.message}</Alert>
      )}
      <TextField
        label="Nome"
        autoComplete="off"
        error={errors.name?.message}
        {...register('name')}
      />
      <TextField
        label="E-mail"
        type="email"
        autoComplete="off"
        hint={
          user?.status === 'pending'
            ? 'Trocar o e-mail manda um novo link de primeiro acesso para o endereço novo.'
            : undefined
        }
        error={errors.email?.message}
        {...register('email', { setValueAs: (value: string) => value.trim() })}
      />

      <Controller
        control={control}
        name="isAdmin"
        render={({ field }) => (
          <div className="flex flex-col gap-1">
            <label className="flex items-center gap-2 text-sm font-medium text-zinc-800">
              <input
                type="checkbox"
                name={field.name}
                ref={field.ref}
                checked={field.value}
                disabled={lockAdmin}
                onBlur={field.onBlur}
                onChange={(event) => field.onChange(event.target.checked)}
                aria-describedby="is-admin-help"
                className="size-4 accent-brand-600"
              />
              Administrador (TI)
            </label>
            <p
              id="is-admin-help"
              className={`text-xs ${errors.isAdmin ? 'text-red-600' : 'text-zinc-500'}`}
            >
              {errors.isAdmin?.message ??
                (lockAdmin
                  ? 'Você não pode tirar o seu próprio perfil de administrador.'
                  : 'Administradores cadastram empresas e usuários.')}
            </p>
          </div>
        )}
      />

      {companies.isPending ? (
        <Spinner label="Carregando empresas…" />
      ) : companies.isError ? (
        <Alert tone="error">{errorMessage(companies.error)}</Alert>
      ) : (
        <Controller
          control={control}
          name="companyIds"
          render={({ field }) => (
            <CompanyPicker
              companies={companies.data}
              linked={user?.companies ?? []}
              value={field.value}
              onChange={field.onChange}
              error={errors.companyIds?.message}
            />
          )}
        />
      )}

      <div className="flex gap-3">
        <Button type="submit" loading={isSubmitting || redirecting}>
          {user ? 'Salvar alterações' : 'Cadastrar e enviar acesso'}
        </Button>
        <Link
          href="/usuarios"
          className="rounded-md px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100"
        >
          Cancelar
        </Link>
      </div>
    </form>
  );
}
