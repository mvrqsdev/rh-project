import { Injectable } from '@nestjs/common';
import {
  AuthenticationStorage,
  type EmailTokenPurpose,
  type EmailTokenRecord,
  type EmailTokenStore,
  type SessionRecord,
  type SessionStore,
} from '@nestjs/authentication';
import type { Prisma } from '../database/prisma/generated/client';
import type {
  EmailToken as PrismaEmailToken,
  Session as PrismaSession,
} from '../database/prisma/generated/client';
import { PrismaService } from '../database/prisma/prisma.service';

/**
 * Quantos links de reset (por propósito) um usuário pode ter pendentes. Além
 * disso, saem os que expiram primeiro. Qualquer um pode pedir um link para
 * qualquer e-mail cadastrado: o limite por usuário mantém a tabela limitada
 * (no máximo usuários × limite), junto com a limpeza dos expirados.
 */
export const MAX_PENDING_EMAIL_TOKENS_PER_USER = 5;

// Sessões e links de e-mail do `@nestjs/authentication` no PostgreSQL, pelo
// Prisma. Cada método segue a regra do contrato do pacote (comentários em
// `SessionStore` e `EmailTokenStore`), conferida pela suíte
// `authenticationStoreContract()` no e2e. Os horários vêm sempre do relógio
// do pacote (os parâmetros), nunca do banco.
@Injectable()
export class PrismaAuthenticationStore
  implements SessionStore, EmailTokenStore
{
  constructor(
    private readonly prisma: PrismaService,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ sessions: this, emailTokens: this });
  }

  // Sessões ----------------------------------------------------------------

  async getSession(id: string): Promise<SessionRecord | undefined> {
    const raw = await this.prisma.session.findUnique({ where: { id } });

    return raw ? toSessionRecord(raw) : undefined;
  }

  async createSession(record: SessionRecord): Promise<void> {
    await this.prisma.$transaction([
      // Mantém a tabela limitada: as sessões expiradas saem aqui.
      this.prisma.session.deleteMany({
        where: { expiresAt: { lte: record.createdAt } },
      }),
      this.prisma.session.create({
        data: {
          id: record.id,
          userId: record.userId,
          createdAt: record.createdAt,
          expiresAt: record.expiresAt,
          lastActiveAt: record.lastActiveAt,
          mfa: record.mfa ?? null,
          metadata: (record.metadata ?? undefined) as
            Prisma.InputJsonValue | undefined,
        },
      }),
    ]);
  }

  async touchSession(id: string, lastActiveAt: Date): Promise<void> {
    // Uma escrita condicional: não ressuscita uma sessão apagada e só anda
    // para frente.
    await this.prisma.session.updateMany({
      where: { id, lastActiveAt: { lt: lastActiveAt } },
      data: { lastActiveAt },
    });
  }

  async deleteSession(id: string): Promise<boolean> {
    const { count } = await this.prisma.session.deleteMany({ where: { id } });

    return count === 1;
  }

  async listUserSessions(userId: string): Promise<SessionRecord[]> {
    const rows = await this.prisma.session.findMany({ where: { userId } });

    return rows.map(toSessionRecord);
  }

  async deleteUserSessions(userId: string): Promise<void> {
    await this.prisma.session.deleteMany({ where: { userId } });
  }

  // Links de e-mail ----------------------------------------------------------

  async saveEmailToken(record: EmailTokenRecord): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.emailToken.deleteMany({
        where: { expiresAt: { lte: record.createdAt } },
      });
      await tx.emailToken.create({
        data: {
          id: record.id,
          purpose: record.purpose,
          userId: record.userId,
          email: record.email,
          fingerprint: record.fingerprint ?? null,
          createdAt: record.createdAt,
          expiresAt: record.expiresAt,
        },
      });

      const overflow = await tx.emailToken.findMany({
        where: { userId: record.userId, purpose: record.purpose },
        orderBy: [{ expiresAt: 'desc' }, { createdAt: 'desc' }],
        skip: MAX_PENDING_EMAIL_TOKENS_PER_USER,
        select: { id: true },
      });
      if (overflow.length > 0) {
        await tx.emailToken.deleteMany({
          where: { id: { in: overflow.map((token) => token.id) } },
        });
      }
    });
  }

  async consumeEmailToken(
    id: string,
    purpose: EmailTokenPurpose,
  ): Promise<EmailTokenRecord | undefined> {
    const raw = await this.prisma.emailToken.findUnique({ where: { id } });
    if (!raw || raw.purpose !== purpose) {
      return undefined;
    }

    // O registro não muda depois de gravado: o que decide quem leva o link é
    // o DELETE. De várias chamadas ao mesmo tempo, só uma apaga a linha.
    const { count } = await this.prisma.emailToken.deleteMany({
      where: { id, purpose },
    });

    return count === 1 ? toEmailTokenRecord(raw) : undefined;
  }

  async deleteUserEmailTokens(
    userId: string,
    purpose: EmailTokenPurpose,
  ): Promise<void> {
    await this.prisma.emailToken.deleteMany({ where: { userId, purpose } });
  }
}

// Campos opcionais voltam ausentes (`undefined`), nunca `null`.
function toSessionRecord(raw: PrismaSession): SessionRecord {
  return {
    id: raw.id,
    userId: raw.userId,
    createdAt: raw.createdAt,
    expiresAt: raw.expiresAt,
    lastActiveAt: raw.lastActiveAt,
    ...(raw.mfa && { mfa: raw.mfa as SessionRecord['mfa'] }),
    ...(raw.metadata !== null && {
      metadata: raw.metadata as Record<string, unknown>,
    }),
  };
}

function toEmailTokenRecord(raw: PrismaEmailToken): EmailTokenRecord {
  return {
    id: raw.id,
    purpose: raw.purpose as EmailTokenPurpose,
    userId: raw.userId,
    email: raw.email,
    ...(raw.fingerprint !== null && { fingerprint: raw.fingerprint }),
    createdAt: raw.createdAt,
    expiresAt: raw.expiresAt,
  };
}
