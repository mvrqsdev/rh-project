import type { Type } from '@nestjs/common';
import type { Mailable } from '@nestjs/mail';
import type {
  Email,
  EmailTemplate,
} from '../../domain/shared/application/email/emails';
import { FirstAccessMail } from './mails/first-access.mail';
import { PasswordResetMail } from './mails/password-reset.mail';
import { TestEmailMail } from './mails/test-email.mail';

// Idioma dos templates: `templates/<nome>.pt-BR.html`.
export const MAIL_LOCALE = 'pt-BR';

export interface MailEntry<TEmail extends Email> {
  /** Monta assunto e contexto do template (`@nestjs/mail`). Registrar no EmailModule. */
  mail: Type<Mailable<TEmail['data']>>;
  /** Dados de exemplo da rota de pré-visualização (`/dev/mail/<template>`). */
  preview: TEmail['data'];
}

// Um item por e-mail do catálogo (`domain/shared/application/email/emails.ts`).
// O tipo exige todos: um e-mail novo sem classe ou sem exemplo não compila.
export const MAILS: {
  [TTemplate in EmailTemplate]: MailEntry<
    Extract<Email, { template: TTemplate }>
  >;
} = {
  'test-email': { mail: TestEmailMail, preview: { name: 'Maria Silva' } },
  'password-reset': {
    mail: PasswordResetMail,
    preview: {
      name: 'Maria Silva',
      url: 'http://localhost:3000/redefinir-senha?token=exemplo',
      expiresAt: '09/12/2026, 15:30',
    },
  },
  'first-access': {
    mail: FirstAccessMail,
    preview: {
      name: 'Maria Silva',
      url: 'http://localhost:3000/primeiro-acesso?token=exemplo',
      expiresAt: '11/12/2026, 15:30',
    },
  },
};

export function isEmailTemplate(name: string): name is EmailTemplate {
  return Object.hasOwn(MAILS, name);
}
