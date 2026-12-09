import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { AuthModule } from './auth/auth.module';
import { DatabaseModule } from './database/database.module';
import { envSchema } from './env/env';
import { EnvModule } from './env/env.module';
import { EventsModule } from './events/events.module';
import { HttpModule } from './http/http.module';
import { EmailModule } from './mail/email.module';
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
    // Tarefas agendadas (`@Cron`), como a limpeza do inbox do outbox.
    ScheduleModule.forRoot(),
    EventsModule,
    DatabaseModule,
    EmailModule,
    FileStorageModule,
    // Antes do HttpModule: o guard global de autenticação vale para todas as rotas.
    AuthModule,
    HttpModule,
  ],
})
export class AppModule {}
