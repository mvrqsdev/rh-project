import { z } from 'zod';

// Mensagens de validação em português para os schemas do `@rh/contracts`, que
// trazem só as regras. O `z.config` vale para o zod inteiro: o web e o
// contracts usam a mesma cópia do pacote (mesma faixa de versão, uma cópia só
// no node_modules). Os formulários importam este módulo, então a configuração
// já vale antes da primeira validação.
export const validationMessage: z.core.$ZodErrorMap = (issue) => {
  const empty =
    issue.input === undefined || issue.input === null || issue.input === '';

  switch (issue.code) {
    case 'invalid_type':
      return empty ? 'Preencha este campo.' : undefined;
    case 'too_small':
      if (issue.origin === 'string') {
        return empty || Number(issue.minimum) <= 1
          ? 'Preencha este campo.'
          : `Use pelo menos ${issue.minimum} caracteres.`;
      }
      return undefined;
    case 'too_big':
      if (issue.origin === 'string') {
        return `Use no máximo ${issue.maximum} caracteres.`;
      }
      if (issue.origin === 'array') {
        return `Selecione no máximo ${issue.maximum}.`;
      }
      return undefined;
    case 'invalid_format':
      if (empty) return 'Preencha este campo.';
      if (issue.format === 'email') return 'Informe um e-mail válido.';
      return undefined;
    default:
      return undefined;
  }
};

// O que a função acima não cobre cai nas mensagens em português do próprio zod.
z.config({ ...z.locales.ptBR(), customError: validationMessage });
