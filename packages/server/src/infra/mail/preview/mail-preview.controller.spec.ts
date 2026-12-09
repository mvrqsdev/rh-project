import { NotFoundException } from '@nestjs/common';
import {
  FileTemplateEngine,
  InMemoryMailTransport,
  MailModule,
} from '@nestjs/mail';
import { Test } from '@nestjs/testing';
import { MAIL_TEMPLATES_DIR } from '../mail-templates-dir';
import { MAILS } from '../mails';
import { MailPreviewController } from './mail-preview.controller';

describe('MailPreviewController', () => {
  let controller: MailPreviewController;
  let mailbox: InMemoryMailTransport;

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
        }),
      ],
      controllers: [MailPreviewController],
    }).compile();

    controller = moduleRef.get(MailPreviewController);
  });

  it('lista todos os e-mails', () => {
    const page = controller.index();

    for (const name of Object.keys(MAILS)) {
      expect(page).toContain(`href="/dev/mail/${name}"`);
    }
  });

  it.each(Object.keys(MAILS))(
    'renderiza %s com o layout, sem enviar',
    async (name) => {
      const html = await controller.preview(name);

      expect(html).toContain('<html lang="pt-BR">');
      expect(html).toContain('Este é um e-mail automático.');
      expect(mailbox.mails).toHaveLength(0);
    },
  );

  it('mostra os dados de exemplo', async () => {
    expect(await controller.preview('test-email')).toContain(
      'Olá, Maria Silva.',
    );
  });

  it.each(['nao-existe', 'toString', '__proto__', '../layout'])(
    'responde 404 para "%s"',
    async (name) => {
      await expect(controller.preview(name)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    },
  );
});
