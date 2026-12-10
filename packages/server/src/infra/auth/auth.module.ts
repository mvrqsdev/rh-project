import './authentication-types';
import { Module } from '@nestjs/common';
import { AuthenticationModule } from '@nestjs/authentication';
import { EmailSender } from '../../domain/shared/application/email/email-sender';
import { PasswordHasher } from '../../domain/users/application/cryptography/password-hasher';
import { TokenGenerator } from '../../domain/users/application/cryptography/token-generator';
import { SendFirstAccessEmailHandler } from '../../domain/users/application/handlers/send-first-access-email.handler';
import { SendPasswordResetEmailHandler } from '../../domain/users/application/handlers/send-password-reset-email.handler';
import { UsersRepository } from '../../domain/users/application/repositories/users-repository';
import { AuthenticateUserService } from '../../domain/users/application/services/authenticate-user.service';
import { CreateInitialAdminService } from '../../domain/users/application/services/create-initial-admin.service';
import { UserSessions } from '../../domain/users/application/sessions/user-sessions';
import { DatabaseModule } from '../database/database.module';
import { EnvModule } from '../env/env.module';
import { EnvService } from '../env/env.service';
import { EmailModule } from '../mail/email.module';
import { AdminGuard } from './admin.guard';
import {
  authenticationOptions,
  firstAccessUrl,
} from './authentication-options';
import { CryptoTokenGenerator } from './crypto-token-generator';
import { OnFirstAccessIssued } from './on-first-access-issued';
import { OnPasswordResetRequested } from './on-password-reset-requested';
import { OutboxPasswordResetHandler } from './outbox-password-reset.handler';
import { PrismaAuthenticationStore } from './prisma-authentication.store';
import { ScryptPasswordHasher } from './scrypt-password-hasher';
import { SessionAuth } from './session-auth';
import { SessionUserSessions } from './session-user-sessions';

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
    EnvModule,
  ],
  providers: [
    PrismaAuthenticationStore,
    SessionAuth,
    OutboxPasswordResetHandler,
    OnPasswordResetRequested,
    AdminGuard,
    ScryptPasswordHasher,
    { provide: PasswordHasher, useExisting: ScryptPasswordHasher },
    CryptoTokenGenerator,
    { provide: TokenGenerator, useExisting: CryptoTokenGenerator },
    SessionUserSessions,
    { provide: UserSessions, useExisting: SessionUserSessions },
    OnFirstAccessIssued,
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
    {
      provide: SendFirstAccessEmailHandler,
      inject: [UsersRepository, EmailSender, TokenGenerator, EnvService],
      useFactory: (
        users: UsersRepository,
        emailSender: EmailSender,
        tokens: TokenGenerator,
        env: EnvService,
      ) =>
        new SendFirstAccessEmailHandler(users, emailSender, tokens, (token) =>
          firstAccessUrl(env.get('WEB_URL'), token),
        ),
    },
  ],
  exports: [
    AuthenticateUserService,
    CreateInitialAdminService,
    AdminGuard,
    PasswordHasher,
    TokenGenerator,
    UserSessions,
  ],
})
export class AuthModule {}
