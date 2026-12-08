import { Injectable } from '@nestjs/common';
import type { Mailable, MailTemplateContent } from '@nestjs/mail';
import type { TestEmail } from '../../../domain/shared/application/email/emails';

// Template: templates/test-email.pt-BR.html
@Injectable()
export class TestEmailMail implements Mailable<TestEmail['data']> {
  render(data: TestEmail['data']): MailTemplateContent {
    return {
      subject: 'E-mail de teste do RH',
      template: 'test-email',
      context: { name: data.name },
    };
  }
}
