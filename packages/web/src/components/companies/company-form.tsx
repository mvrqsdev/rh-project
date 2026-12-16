'use client';

import '@/lib/validation';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  COMPANY_LOGO_CONTENT_TYPES,
  type CompanyDTO,
  companyRequestSchema,
  MAX_COMPANY_LOGO_BYTES,
} from '@rh/contracts';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Controller, type UseFormSetError, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { ApiError } from '@/lib/api/client';
import {
  createCompany,
  updateCompany,
  uploadCompanyLogo,
} from '@/lib/api/companies';
import { formatCnpj, isValidCnpj } from '@/lib/cnpj';
import { COMPANIES_KEY, invalidateCompanies } from '@/lib/companies/queries';
import { errorMessage } from '@/lib/errors';
import { setFlash } from '@/lib/flash';
import { LogoField } from './logo-field';

// O schema do contrato (nome e CNPJ), mais o que o web confere antes de
// enviar: os dígitos verificadores do CNPJ e a logo, com as mesmas regras do
// server.
export const companyFormSchema = companyRequestSchema.extend({
  cnpj: companyRequestSchema.shape.cnpj.refine(
    isValidCnpj,
    'CNPJ inválido. Confira os números.',
  ),
  logo: z
    .custom<File>((value) => value instanceof File)
    .refine((file) => file.size > 0, 'O arquivo da logo está vazio.')
    .refine(
      (file) =>
        (COMPANY_LOGO_CONTENT_TYPES as readonly string[]).includes(file.type),
      'A logo deve ser uma imagem PNG, JPG ou WebP.',
    )
    .refine(
      (file) => file.size <= MAX_COMPANY_LOGO_BYTES,
      'A logo deve ter até 2 MB.',
    )
    .nullable(),
});

export type CompanyFormValues = z.infer<typeof companyFormSchema>;

/**
 * Leva o erro do server ao campo dele: CNPJ inválido ou já cadastrado (400 e
 * 409), nome inválido e logo recusada (400). O resto (empresa que não existe,
 * alteração simultânea) aparece acima do formulário.
 */
export function applyCompanyError(
  error: unknown,
  setError: UseFormSetError<CompanyFormValues>,
): void {
  const message = errorMessage(error);
  if (
    error instanceof ApiError &&
    (error.status === 400 || error.status === 409)
  ) {
    if (/cnpj/i.test(message)) {
      return setError('cnpj', { message }, { shouldFocus: true });
    }
    if (error.status === 400 && /logo/i.test(message)) {
      return setError('logo', { message });
    }
    if (error.status === 400 && /nome/i.test(message)) {
      return setError('name', { message }, { shouldFocus: true });
    }
  }
  setError('root.server', { message });
}

export interface CompanyFormProps {
  /** Sem empresa: cadastro. */
  company?: CompanyDTO;
}

export function CompanyForm({ company }: CompanyFormProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  // Entre salvar e a próxima página abrir, o botão continua ocupado.
  const [redirecting, setRedirecting] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting, dirtyFields },
  } = useForm<CompanyFormValues>({
    resolver: zodResolver(companyFormSchema),
    defaultValues: {
      name: company?.name ?? '',
      cnpj: company ? formatCnpj(company.cnpj) : '',
      logo: null,
    },
  });

  async function onSubmit({ name, cnpj, logo }: CompanyFormValues) {
    // 1. Nome e CNPJ. Na edição, só se mudaram: trocar só a logo não regrava.
    let saved = company;
    try {
      if (!company) {
        saved = await createCompany({ name, cnpj });
      } else if (dirtyFields.name || dirtyFields.cnpj) {
        saved = await updateCompany(company.id, { name, cnpj });
      }
    } catch (error) {
      applyCompanyError(error, setError);
      return;
    }
    if (!saved) return;

    // 2. A logo, numa segunda chamada: a empresa precisa existir antes.
    let logoError: unknown = null;
    if (logo) {
      try {
        saved = await uploadCompanyLogo(saved.id, logo);
      } catch (error) {
        logoError = error;
      }
    }

    if (logoError === null) {
      setRedirecting(true);
      await invalidateCompanies(queryClient, { refetchType: 'none' });
      setFlash(
        company
          ? `Alterações em ${saved.name} salvas.`
          : `${saved.name} foi cadastrada.`,
      );
      router.push('/empresas');
      return;
    }

    // A empresa foi salva, mas a logo não.
    const message = errorMessage(logoError);
    if (!company) {
      // Cadastrar de novo daria CNPJ repetido: segue para a edição, onde dá
      // para tentar a logo outra vez.
      setRedirecting(true);
      await invalidateCompanies(queryClient, { refetchType: 'none' });
      setFlash(
        `${saved.name} foi cadastrada, mas a logo não foi enviada: ${message}`,
        'error',
      );
      router.replace(`/empresas/${saved.id}`);
      return;
    }
    // Na edição, o que foi salvo vira o novo ponto de partida, e a logo
    // continua escolhida para tentar de novo.
    const otherChangesSaved = Boolean(dirtyFields.name || dirtyFields.cnpj);
    queryClient.setQueryData([...COMPANIES_KEY, 'detail', saved.id], saved);
    await invalidateCompanies(queryClient, { refetchType: 'none' });
    reset({ name: saved.name, cnpj: formatCnpj(saved.cnpj), logo });
    // Logo recusada pelo server (tipo, tamanho): o erro é do campo.
    const rejected =
      logoError instanceof ApiError &&
      logoError.status === 400 &&
      /logo/i.test(message);
    if (rejected) setError('logo', { message });
    if (otherChangesSaved) {
      setError('root.server', {
        message: rejected
          ? 'O nome e o CNPJ foram salvos, mas a logo não foi enviada.'
          : `O nome e o CNPJ foram salvos, mas a logo não foi enviada: ${message}`,
      });
    } else if (!rejected) {
      setError('root.server', {
        message: `A logo não foi enviada: ${message}`,
      });
    }
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit(onSubmit)}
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
      <Controller
        control={control}
        name="cnpj"
        render={({ field }) => (
          <TextField
            label="CNPJ"
            autoComplete="off"
            inputMode="text"
            placeholder="00.000.000/0000-00"
            hint="Numérico ou alfanumérico, com ou sem pontuação."
            error={errors.cnpj?.message}
            name={field.name}
            ref={field.ref}
            value={field.value}
            onBlur={field.onBlur}
            onChange={(event) => field.onChange(formatCnpj(event.target.value))}
          />
        )}
      />
      <Controller
        control={control}
        name="logo"
        render={({ field }) => (
          <LogoField
            currentUrl={company?.logoUrl ?? null}
            value={field.value}
            onChange={field.onChange}
            error={errors.logo?.message}
          />
        )}
      />

      <div className="flex gap-3">
        <Button type="submit" loading={isSubmitting || redirecting}>
          {company ? 'Salvar alterações' : 'Cadastrar empresa'}
        </Button>
        <Link
          href="/empresas"
          className="rounded-md px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100"
        >
          Cancelar
        </Link>
      </div>
    </form>
  );
}
