import { Module } from '@nestjs/common';
import { ConditionalModule } from '@nestjs/config';
import { FileTemplateEngine, MailModule, SmtpTransport } from '@nestjs/mail';
import { EmailSender } from '../../domain/shared/application/email/email-sender';
import { EnvModule } from '../env/env.module';
import { EnvService } from '../env/env.service';
import { MAIL_TEMPLATES_DIR } from './mail-templates-dir';
import { MailerEmailSender } from './mailer-email-sender';
import { FirstAccessMail } from './mails/first-access.mail';
import { PasswordResetMail } from './mails/password-reset.mail';
import { TestEmailMail } from './mails/test-email.mail';
import { MailPreviewModule } from './preview/mail-preview.module';

@Module({
  imports: [
    // Global: o `Mailer` pode ser injetado em qualquer módulo. Nos testes,
    // troque o transporte com `.overrideProvider(MailTransport)`.
    MailModule.forRootAsync({
      imports: [EnvModule],
      inject: [EnvService],
      useFactory: (env: EnvService) => ({
        transport: new SmtpTransport({ url: env.get('SMTP_URL'), pool: true }),
        templates: new FileTemplateEngine({
          dir: MAIL_TEMPLATES_DIR,
          layout: 'layout',
          // Em dev, edições nos templates aparecem sem reiniciar.
          cache: env.get('NODE_ENV') === 'production',
        }),
        from: env.get('MAIL_FROM'),
      }),
    }),
    // Lê o NODE_ENV depois que o ConfigModule carregou o .env.
    ConditionalModule.registerWhen(
      MailPreviewModule,
      (env) => env.NODE_ENV !== 'production',
    ),
  ],
  providers: [
    // Classes dos e-mails (`mails.ts`).
    TestEmailMail,
    PasswordResetMail,
    FirstAccessMail,
    MailerEmailSender,
    { provide: EmailSender, useExisting: MailerEmailSender },
  ],
  exports: [EmailSender],
})
export class EmailModule {}
