import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configureApp } from './configure-app';
import { EnvService } from './env/env.service';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {});
  const configService = app.get(EnvService);
  const port = configService.get('PORT');

  // No SIGTERM, o relay do outbox para de buscar mensagens, termina as
  // entregas em andamento e libera os leases das que ainda não começou (outra
  // instância assume na hora). O pool do SMTP também fecha.
  app.enableShutdownHooks();
  configureApp(app);

  await app.listen(port, '0.0.0.0');
}

void bootstrap();
