import type { EmailSender } from '../../src/domain/shared/application/email/email-sender';
import type { Email } from '../../src/domain/shared/application/email/emails';

export interface SentEmail {
  to: string;
  email: Email;
}

// Substituto do EmailSender nos testes unitários dos handlers. Nos e2e, use
// o `InMemoryMailTransport` do `@nestjs/mail`, que testa também o template.
export class InMemoryEmailSender implements EmailSender {
  readonly sent: SentEmail[] = [];

  send(to: string, email: Email): Promise<void> {
    this.sent.push({ to, email });
    return Promise.resolve();
  }
}
