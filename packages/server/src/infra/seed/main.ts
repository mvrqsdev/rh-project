// Seed do administrador inicial: `npm run db:seed -w server` (dev) ou
// `node dist/infra/seed/main` (produção, depois do build). Lê
// SEED_ADMIN_NAME, SEED_ADMIN_EMAIL e SEED_ADMIN_PASSWORD. Pode rodar mais
// de uma vez: se o e-mail já existe, não muda nada.
import './disable-outbox-relay';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { OutboxRelay } from '@nestjs/outbox';
import { CreateInitialAdminService } from '../../domain/users/application/services/create-initial-admin.service';
import { AppModule } from '../app.module';
import { EnvService } from '../env/env.service';

async function seed(): Promise<void> {
  const logger = new Logger('Seed');
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });

  try {
    if (app.get(OutboxRelay).running) {
      throw new Error('O relay do outbox não deveria rodar no seed.');
    }

    const env = app.get(EnvService);
    const name = env.get('SEED_ADMIN_NAME');
    const email = env.get('SEED_ADMIN_EMAIL');
    const password = env.get('SEED_ADMIN_PASSWORD');
    if (!name || !email || !password) {
      throw new Error(
        'Defina SEED_ADMIN_NAME, SEED_ADMIN_EMAIL e SEED_ADMIN_PASSWORD (mínimo de 8 caracteres) para criar o administrador.',
      );
    }

    const result = await app
      .get(CreateInitialAdminService)
      .execute({ name, email, password });
    if (result.isLeft()) {
      throw result.value;
    }
    const { user, created } = result.value;

    logger.log(
      created
        ? `Administrador ${user.email} criado.`
        : `Administrador ${user.email} já existe: nada mudou.`,
    );
  } finally {
    await app.close();
  }
}

seed().catch((error: unknown) => {
  new Logger('Seed').error(error);
  process.exitCode = 1;
});
