import { Public } from '@nestjs/authentication';
import {
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
} from '@nestjs/common';
import { Mailer } from '@nestjs/mail';
import type { Email } from '../../../domain/shared/application/email/emails';
import { isEmailTemplate, MAIL_LOCALE, type MailEntry, MAILS } from '../mails';

// Pré-visualização dos e-mails com os dados de exemplo de `mails.ts`, sem
// enviar nada. Só existe fora de produção (MailPreviewModule).
//
//   GET /dev/mail               lista os e-mails
//   GET /dev/mail/test-email    o HTML do e-mail, com o layout
// Sem sessão: a rota só existe fora de produção.
@Public()
@Controller('dev/mail')
export class MailPreviewController {
  constructor(private readonly mailer: Mailer) {}

  @Get()
  @Header('content-type', 'text/html; charset=utf-8')
  index(): string {
    const links = Object.keys(MAILS)
      .map((name) => `<li><a href="/dev/mail/${name}">${name}</a></li>`)
      .join('');

    return `<!doctype html><meta charset="utf-8"><title>E-mails</title><h1>E-mails</h1><ul>${links}</ul>`;
  }

  @Get(':template')
  @Header('content-type', 'text/html; charset=utf-8')
  async preview(@Param('template') template: string): Promise<string> {
    if (!isEmailTemplate(template)) {
      throw new NotFoundException(`E-mail "${template}" não existe.`);
    }

    const { mail, preview }: MailEntry<Email> = MAILS[template];
    const message = await this.mailer.render(mail, {
      data: preview,
      locale: MAIL_LOCALE,
    });

    return message.html ?? '';
  }
}
