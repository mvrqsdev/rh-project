import type { DomainEvent } from '../../../../core/events/domain-event';

// Alguém pediu "esqueci minha senha" para um usuário ativo. Gerado pela infra
// (o `@nestjs/authentication` cria o link), gravado no outbox e entregue ao
// `SendPasswordResetEmailHandler`.
//
// O payload leva o link com o token: ele fica no outbox até o e-mail sair
// (segundos, normalmente) e numa dead letter, se o envio falhar de vez. O
// token vale 1h e só uma vez.
export const PASSWORD_RESET_REQUESTED = 'users.password-reset-requested';

export type PasswordResetRequestedEvent = DomainEvent<
  typeof PASSWORD_RESET_REQUESTED,
  {
    userId: string;
    /** O endereço guardado na conta: o link só funciona para ele. */
    email: string;
    url: string;
    /** ISO 8601. */
    expiresAt: string;
  }
>;
