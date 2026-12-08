import type { Email } from './emails';

// Envio de e-mail transacional, sem depender do provedor nem do outbox. A
// implementação fica na infra (`MailerEmailSender`, com `@nestjs/mail`).
//
// Use num `EventHandler` (no `application` do contexto), ligado na infra como
// consumidor do outbox: o e-mail sai depois do commit, com retry, e as falhas
// ficam visíveis como dead letters. Não envie direto de um service, no meio
// de um caso de uso: uma falha do provedor quebraria a ação do usuário.
export abstract class EmailSender {
  /**
   * Envia o e-mail para `to`. Rejeita se o envio falhar. Dentro de um
   * consumidor do outbox, a falha volta para o relay, que tenta de novo (ou
   * manda para dead letter, se o erro for permanente).
   */
  abstract send(to: string, email: Email): Promise<void>;
}
