import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { OutboxModule } from '@nestjs/outbox';
import { DatabaseModule } from './database/database.module';
import { envSchema } from './env/env';
import { EnvModule } from './env/env.module';
import { HttpModule } from './http/http.module';
import { FileStorageModule } from './storage/file-storage.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      validate: (env) => envSchema.parse(env),
      isGlobal: true,
      // Nos testes, as variáveis vêm de test/setup-env.ts, nunca do .env local.
      ignoreEnvFile: process.env.NODE_ENV === 'test',
    }),
    EnvModule,
    // Relay desligado até existir o primeiro consumidor: o envio (relay,
    // retry, dead letters e e-mail) entra na #14. Por enquanto, os eventos só
    // são gravados no outbox, na transação do agregado.
    OutboxModule.forRoot({ relay: { enabled: false } }),
    DatabaseModule,
    FileStorageModule,
    HttpModule,
  ],
})
export class AppModule {}
