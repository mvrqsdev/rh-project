import { Injectable, type Type } from '@nestjs/common';
import { type Mailable, Mailer, MailError } from '@nestjs/mail';
import { NonRetryableMessageError } from '@nestjs/outbox';
import type { EmailSender } from '../../domain/shared/application/email/email-sender';
import type { Email } from '../../domain/shared/application/email/emails';
import { currentOutboxDelivery } from '../events/outbox-delivery';
import { MAIL_LOCALE, MAILS } from './mails';

// `EmailSender` com o `@nestjs/mail`. Dentro de um consumidor do outbox:
//
// - `retry: false`: quem tenta de novo é o outbox, com o backoff dele. Com
//   retry nas duas camadas, as tentativas se multiplicam.
// - `idempotencyKey`: derivada do id da mensagem, igual em toda reentrega.
//   Gera o mesmo `Message-ID`, e o cliente de e-mail descarta a cópia se um
//   crash entre o envio e o registro no inbox fizer o e-mail sair de novo.
//   A chave junta mensagem, consumidor, template e destinatário: numa mesma
//   entrega, mande cada template no máximo uma vez para cada destinatário,
//   ou o segundo e-mail sai com o mesmo `Message-ID` e pode ser descartado.
// - Erro permanente do provedor (`MailError` com `permanent`: endereço
//   recusado, template quebrado) vira `NonRetryableMessageError`, e a
//   mensagem vai direto para dead letter, sem gastar as tentativas.
//
// Fora do outbox, usa o retry padrão do mailer (3 tentativas).
@Injectable()
export class MailerEmailSender implements EmailSender {
  constructor(private readonly mailer: Mailer) {}

  async send(to: string, email: Email): Promise<void> {
    const delivery = currentOutboxDelivery();
    const mail: Type<Mailable<Email['data']>> = MAILS[email.template].mail;

    try {
      await this.mailer.send(mail, {
        to,
        data: email.data,
        locale: MAIL_LOCALE,
        ...(delivery && {
          retry: false,
          signal: delivery.signal,
          idempotencyKey: [
            delivery.messageId,
            delivery.consumer,
            email.template,
            to,
          ].join(':'),
        }),
      });
    } catch (error) {
      if (delivery && error instanceof MailError && error.permanent) {
        throw new NonRetryableMessageError(error.message, { cause: error });
      }
      throw error;
    }
  }
}
