import './authentication-types';
import { Module } from '@nestjs/common';
import { AuthenticationModule } from '@nestjs/authentication';
import { EmailSender } from '../../domain/shared/application/email/email-sender';
import { PasswordHasher } from '../../domain/users/application/cryptography/password-hasher';
import { SendPasswordResetEmailHandler } from '../../domain/users/application/handlers/send-password-reset-email.handler';
import { UsersRepository } from '../../domain/users/application/repositories/users-repository';
import { AuthenticateUserService } from '../../domain/users/application/services/authenticate-user.service';
import { CreateInitialAdminService } from '../../domain/users/application/services/create-initial-admin.service';
import { DatabaseModule } from '../database/database.module';
import { EnvModule } from '../env/env.module';
import { EnvService } from '../env/env.service';
import { EmailModule } from '../mail/email.module';
import { AdminGuard } from './admin.guard';
import { authenticationOptions } from './authentication-options';
import { OnPasswordResetRequested } from './on-password-reset-requested';
import { OutboxPasswordResetHandler } from './outbox-password-reset.handler';
import { PrismaAuthenticationStore } from './prisma-authentication.store';
import { ScryptPasswordHasher } from './scrypt-password-hasher';
import { SessionAuth } from './session-auth';

// Autenticação com o `@nestjs/authentication`. O guard dele é global: toda
// rota exige sessão, menos as marcadas com `@Public()`. Rotas de admin usam
// `@AdminOnly()`.
//
// Os services do domínio não conhecem o Nest: entram aqui por `useFactory`.
@Module({
  imports: [
    AuthenticationModule.forRootAsync({
      imports: [EnvModule],
      inject: [EnvService],
      useFactory: (env: EnvService) =>
        authenticationOptions({ WEB_URL: env.get('WEB_URL') }),
    }),
    DatabaseModule,
    EmailModule,
  ],
  providers: [
    PrismaAuthenticationStore,
    SessionAuth,
    OutboxPasswordResetHandler,
    OnPasswordResetRequested,
    AdminGuard,
    ScryptPasswordHasher,
    { provide: PasswordHasher, useExisting: ScryptPasswordHasher },
    {
      provide: AuthenticateUserService,
      inject: [UsersRepository, PasswordHasher],
      useFactory: (users: UsersRepository, hasher: PasswordHasher) =>
        new AuthenticateUserService(users, hasher),
    },
    {
      provide: CreateInitialAdminService,
      inject: [UsersRepository, PasswordHasher],
      useFactory: (users: UsersRepository, hasher: PasswordHasher) =>
        new CreateInitialAdminService(users, hasher),
    },
    {
      provide: SendPasswordResetEmailHandler,
      inject: [UsersRepository, EmailSender],
      useFactory: (users: UsersRepository, emailSender: EmailSender) =>
        new SendPasswordResetEmailHandler(users, emailSender),
    },
  ],
  exports: [AuthenticateUserService, CreateInitialAdminService, AdminGuard],
})
export class AuthModule {}
