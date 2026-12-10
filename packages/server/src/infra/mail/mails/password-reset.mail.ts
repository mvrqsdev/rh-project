import { Injectable } from '@nestjs/common';
import type { Mailable, MailTemplateContent } from '@nestjs/mail';
import type { PasswordResetEmail } from '../../../domain/shared/application/email/emails';

// Template: templates/password-reset.pt-BR.html
@Injectable()
export class PasswordResetMail implements Mailable<PasswordResetEmail['data']> {
  render(data: PasswordResetEmail['data']): MailTemplateContent {
    return {
      subject: 'Redefinição de senha do RH',
      template: 'password-reset',
      context: { name: data.name, url: data.url, expiresAt: data.expiresAt },
    };
  }
}
