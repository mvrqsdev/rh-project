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
import { useLayoutEffect, useRef, useState } from 'react';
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
import { formatCnpj, isValidCnpj, normalizeCnpj } from '@/lib/cnpj';
import { COMPANIES_KEY, invalidateCompanies } from '@/lib/companies/queries';
import { errorMessage } from '@/lib/errors';
import { setFlash } from '@/lib/flash';
import { CnpjField } from './cnpj-field';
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

const EMPTY: CompanyFormValues = { name: '', cnpj: '', logo: null };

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
  // Nome e CNPJ como estão no server: na edição, decide se o PUT é preciso.
  const saved = useRef({
    name: company?.name ?? '',
    cnpj: company?.cnpj ?? '',
  });
  // Os valores com que o formulário recomeça depois de salvar e sair.
  const restart = useRef<CompanyFormValues | null>(null);

  const {
    register,
    control,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CompanyFormValues>({
    resolver: zodResolver(companyFormSchema),
    defaultValues: {
      name: company?.name ?? '',
      cnpj: company ? formatCnpj(company.cnpj) : '',
      logo: null,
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

  function leave(
    to: string,
    values: CompanyFormValues,
    navigate: 'push' | 'replace',
  ) {
    restart.current = values;
    router[navigate](to);
  }

  async function onSubmit({ name, cnpj, logo }: CompanyFormValues) {
    // 1. Nome e CNPJ. Na edição, só se mudaram: trocar só a logo não regrava.
    const changed =
      !company ||
      name !== saved.current.name ||
      normalizeCnpj(cnpj) !== saved.current.cnpj;
    let current = company;
    try {
      if (!company) {
        current = await createCompany({ name, cnpj });
      } else if (changed) {
        current = await updateCompany(company.id, { name, cnpj });
      }
    } catch (error) {
      applyCompanyError(error, setError);
      return;
    }
    if (!current) return;
    saved.current = { name: current.name, cnpj: current.cnpj };

    // 2. A logo, numa segunda chamada: a empresa precisa existir antes.
    let logoError: unknown = null;
    if (logo) {
      try {
        current = await uploadCompanyLogo(current.id, logo);
      } catch (error) {
        logoError = error;
      }
    }

    // O detalhe já fica com o que foi salvo: abrir a edição de novo não
    // começa do cache anterior.
    queryClient.setQueryData([...COMPANIES_KEY, 'detail', current.id], current);
    await invalidateCompanies(queryClient, { refetchType: 'none' });

    if (logoError === null) {
      setRedirecting(true);
      setFlash(
        '/empresas',
        company
          ? `Alterações em ${current.name} salvas.`
          : `${current.name} foi cadastrada.`,
      );
      leave(
        '/empresas',
        company
          ? { name: current.name, cnpj: formatCnpj(current.cnpj), logo: null }
          : EMPTY,
        'push',
      );
      return;
    }

    // A empresa foi salva, mas a logo não.
    const message = errorMessage(logoError);
    if (!company) {
      // Cadastrar de novo daria CNPJ repetido: segue para a edição, onde dá
      // para tentar a logo outra vez.
      setRedirecting(true);
      setFlash(
        `/empresas/${current.id}`,
        `${current.name} foi cadastrada, mas a logo não foi enviada: ${message}`,
        'error',
      );
      leave(`/empresas/${current.id}`, EMPTY, 'replace');
      return;
    }
    // Na edição, fica na página com a logo escolhida, para tentar de novo.
    // Logo recusada pelo server (tipo, tamanho): o erro é do campo.
    const rejected =
      logoError instanceof ApiError &&
      logoError.status === 400 &&
      /logo/i.test(message);
    if (rejected) setError('logo', { message });
    if (changed) {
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
      <Controller
        control={control}
        name="cnpj"
        render={({ field }) => (
          <CnpjField
            name={field.name}
            ref={field.ref}
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
            error={errors.cnpj?.message}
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
