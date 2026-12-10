import { Module } from '@nestjs/common';
import { MailPreviewController } from './mail-preview.controller';

// Importado pelo EmailModule só fora de produção (`ConditionalModule`).
@Module({
  controllers: [MailPreviewController],
})
export class MailPreviewModule {}
