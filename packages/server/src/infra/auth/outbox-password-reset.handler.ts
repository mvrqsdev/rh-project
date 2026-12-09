import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  PasswordResetHandler,
  type PasswordResetAccount,
  type PasswordResetLink,
} from '@nestjs/authentication';
import { Outbox } from '@nestjs/outbox';
import { UsersRepository } from '../../domain/users/application/repositories/users-repository';
import {
  PASSWORD_RESET_REQUESTED,
  type PasswordResetRequestedEvent,
} from '../../domain/users/enterprise/events/password-reset-requested';
import type { PrismaTransaction } from '../database/prisma/aggregate-transaction';
import { PrismaService } from '../database/prisma/prisma.service';

// A parte do "esqueci minha senha" que o `PasswordResetService` do pacote
// deixa para a aplicação: achar a conta, entregar o link e gravar a senha.
//
// O link não é enviado aqui: vira uma mensagem do outbox, e o
// `SendPasswordResetEmailHandler` manda o e-mail pelo relay, com retry. Um
// SMTP fora do ar não perde o pedido.
@Injectable()
export class OutboxPasswordResetHandler extends PasswordResetHandler {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly prisma: PrismaService,
    private readonly outbox: Outbox<PrismaTransaction>,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerHandler('passwordReset', this);
  }

  /** Usuário inativo não recebe link: ele não pode entrar de qualquer jeito. */
  async findUser(email: string): Promise<PasswordResetAccount | null> {
    const user = await this.usersRepository.findByEmail(email);
    if (!user?.isActive) {
      return null;
    }

    return {
      id: user.id.toString(),
      email: user.email,
      passwordHash: user.passwordHash,
    };
  }

  async send(link: PasswordResetLink): Promise<void> {
    const event: PasswordResetRequestedEvent = {
      topic: PASSWORD_RESET_REQUESTED,
      payload: {
        userId: link.userId,
        email: link.email,
        url: link.url,
        expiresAt: link.expiresAt.toISOString(),
      },
    };

    await this.prisma.$transaction(async (tx) => {
      await this.outbox.add(tx, { ...event, key: link.userId });
    });
    this.outbox.notify();
  }

  async updatePassword(userId: string, passwordHash: string): Promise<void> {
    const user = await this.usersRepository.findById(userId);
    if (!user) {
      // O pacote só chama com o usuário do link, que acabou de conferir.
      throw new Error(`Usuário ${userId} não existe.`);
    }

    user.changePasswordHash(passwordHash);
    await this.usersRepository.save(user);
  }
}
