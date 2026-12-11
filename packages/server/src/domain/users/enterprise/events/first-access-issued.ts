import type { DomainEvent } from '../../../../core/events/domain-event';

// Um link de primeiro acesso saiu para o usuário: no cadastro (`UserCreated`)
// ou num reenvio (`FirstAccessResent`, também quando o admin troca o e-mail
// de quem ainda não entrou). Os dois vão para o outbox na transação do save e
// chegam ao `SendFirstAccessEmailHandler`.
//
// O payload leva o token: ele fica no outbox até o e-mail sair (segundos,
// normalmente) e numa dead letter, se o envio falhar de vez. No banco do
// usuário só fica o hash. O token vale 48h, uma vez, e só o último enviado.
export const USER_CREATED = 'users.user-created';
export const FIRST_ACCESS_RESENT = 'users.first-access-resent';

export type FirstAccessIssuedPayload = {
  userId: string;
  /** O endereço do usuário quando o link saiu: o e-mail vai para ele. */
  email: string;
  token: string;
  /** ISO 8601. */
  expiresAt: string;
};

export type UserCreatedEvent = DomainEvent<
  typeof USER_CREATED,
  FirstAccessIssuedPayload
>;

export type FirstAccessResentEvent = DomainEvent<
  typeof FIRST_ACCESS_RESENT,
  FirstAccessIssuedPayload
>;

export type FirstAccessIssuedEvent = UserCreatedEvent | FirstAccessResentEvent;
