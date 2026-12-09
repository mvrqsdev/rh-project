import type { OutboxHandlerContext } from '@nestjs/outbox';
import { NonRetryableMessageError } from '@nestjs/outbox';
import {
  FileTemplateEngine,
  InMemoryMailTransport,
  MailConnectionError,
  MailModule,
  MailSmtpError,
} from '@nestjs/mail';
import { Test } from '@nestjs/testing';
import type { DomainEvent } from '../../core/events/domain-event';
import type { Email } from '../../domain/shared/application/email/emails';
import { deliverToHandler } from '../events/outbox-delivery';
import { MAIL_TEMPLATES_DIR } from './mail-templates-dir';
import { MailerEmailSender } from './mailer-email-sender';
import { TestEmailMail } from './mails/test-email.mail';

const EMAIL: Email = { template: 'test-email', data: { name: 'Maria' } };

describe('MailerEmailSender', () => {
  let mailbox: InMemoryMailTransport;
  let sender: MailerEmailSender;

  beforeEach(async () => {
    mailbox = new InMemoryMailTransport();
    const moduleRef = await Test.createTestingModule({
      imports: [
        MailModule.forRoot({
          transport: mailbox,
          templates: new FileTemplateEngine({
            dir: MAIL_TEMPLATES_DIR,
            layout: 'layout',
          }),
          from: 'RH <nao-responda@rh.test>',
          // Sem espera entre as tentativas fora do outbox.
          retry: { attempts: 3, backoff: { delay: 0 } },
        }),
      ],
      providers: [TestEmailMail, MailerEmailSender],
    }).compile();

    sender = moduleRef.get(MailerEmailSender);
  });

  // Executa `work` como se estivesse num consumidor do outbox.
  function inDelivery(
    work: () => Promise<void>,
    { messageId = 'msg-1', consumer = 'tests.consumer' } = {},
  ): Promise<void> {
    const context = {
      message: { id: messageId, topic: 'tests.topic' },
      consumer,
      attempt: 1,
      signal: new AbortController().signal,
    } as unknown as OutboxHandlerContext;

    return deliverToHandler<DomainEvent>({ handle: work }, {}, context);
  }

  it('envia o e-mail do template, com o layout, para o destinatário', async () => {
    await sender.send('maria@exemplo.com', EMAIL);

    const mail = mailbox.assertSent({
      to: 'maria@exemplo.com',
      mail: TestEmailMail,
      template: 'test-email',
    });
    expect(mail.subject).toBe('E-mail de teste do RH');
    expect(mail.from.address).toBe('nao-responda@rh.test');
    expect(mail.message.locale).toBe('pt-BR');
    expect(mail.html).toContain('Olá, Maria.');
    // Layout
    expect(mail.html).toContain('<html lang="pt-BR">');
    expect(mail.html).toContain('Este é um e-mail automático.');
    // Texto derivado do HTML
    expect(mail.text).toContain('Olá, Maria.');
  });

  it('escapa os dados no HTML', async () => {
    await sender.send('maria@exemplo.com', {
      template: 'test-email',
      data: { name: '<script>alert(1)</script>' },
    });

    const { html } = mailbox.assertSent();
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  describe('fora do outbox', () => {
    it('tenta de novo uma falha temporária (retry do mailer)', async () => {
      mailbox.failNext(
        new MailConnectionError('SMTP fora do ar', { permanent: false }),
      );

      await sender.send('maria@exemplo.com', EMAIL);

      mailbox.assertSent({ to: 'maria@exemplo.com' });
    });

    it('repassa o erro permanente do provedor como está', async () => {
      const error = new MailSmtpError('RCPT TO', {
        code: 550,
        text: 'User unknown',
      });
      mailbox.failNext(error);

      await expect(sender.send('maria@exemplo.com', EMAIL)).rejects.toBe(error);
    });
  });

  describe('dentro de um consumidor do outbox', () => {
    it('não tenta de novo: a falha temporária volta para o relay', async () => {
      const error = new MailConnectionError('SMTP fora do ar', {
        permanent: false,
      });
      mailbox.failNext(error);

      await expect(
        inDelivery(() => sender.send('maria@exemplo.com', EMAIL)),
      ).rejects.toBe(error);
      mailbox.assertNotSent();
    });

    it('converte o erro permanente em NonRetryableMessageError (dead letter direto)', async () => {
      const error = new MailSmtpError('RCPT TO', {
        code: 550,
        text: 'User unknown',
      });
      mailbox.failNext(error);

      const rejection = inDelivery(() =>
        sender.send('maria@exemplo.com', EMAIL),
      );

      await expect(rejection).rejects.toBeInstanceOf(NonRetryableMessageError);
      await expect(rejection).rejects.toMatchObject({ cause: error });
    });

    it('a reentrega da mesma mensagem gera o mesmo Message-ID', async () => {
      await inDelivery(() => sender.send('maria@exemplo.com', EMAIL));
      await inDelivery(() => sender.send('maria@exemplo.com', EMAIL));

      const [first, second] = mailbox.mails;
      expect(first.messageId).toBe(second.messageId);
    });

    it('mensagens, consumidores e destinatários diferentes geram Message-IDs diferentes', async () => {
      await inDelivery(() => sender.send('maria@exemplo.com', EMAIL));
      await inDelivery(() => sender.send('maria@exemplo.com', EMAIL), {
        messageId: 'msg-2',
      });
      await inDelivery(() => sender.send('maria@exemplo.com', EMAIL), {
        consumer: 'tests.other-consumer',
      });
      await inDelivery(() => sender.send('joao@exemplo.com', EMAIL));

      const ids = new Set(mailbox.mails.map((mail) => mail.messageId));
      expect(ids.size).toBe(4);
    });
  });
});
