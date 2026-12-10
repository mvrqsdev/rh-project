import { Injectable } from '@nestjs/common';
import type { Mailable, MailTemplateContent } from '@nestjs/mail';
import type { FirstAccessEmail } from '../../../domain/shared/application/email/emails';

// Template: templates/first-access.pt-BR.html
@Injectable()
export class FirstAccessMail implements Mailable<FirstAccessEmail['data']> {
  render(data: FirstAccessEmail['data']): MailTemplateContent {
    return {
      subject: 'Seu acesso ao RH',
      template: 'first-access',
      context: { name: data.name, url: data.url, expiresAt: data.expiresAt },
    };
  }
}
