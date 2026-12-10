import type { EventHandler } from '../../../../core/events/event-handler';
import { EmailSender } from '../../../shared/application/email/email-sender';
import { formatExpiresAt } from '../../../shared/application/email/format-expires-at';
import type { PasswordResetRequestedEvent } from '../../enterprise/events/password-reset-requested';
import { UsersRepository } from '../repositories/users-repository';

// Envia o link de "esqueci minha senha". Um usuário apagado ou inativado
// depois do pedido não recebe o e-mail. Um link que venceu enquanto o envio
// era tentado de novo (SMTP fora do ar por mais de 1h) também não: o e-mail
// só levaria a um erro, e a pessoa pode pedir outro.
export class SendPasswordResetEmailHandler implements EventHandler<PasswordResetRequestedEvent> {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly emailSender: EmailSender,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async handle({ payload }: PasswordResetRequestedEvent): Promise<void> {
    const expiresAt = new Date(payload.expiresAt);
    if (expiresAt <= this.now()) {
      return;
    }

    const user = await this.usersRepository.findById(payload.userId);
    // E-mail trocado por um admin depois do pedido: o link já não vale (o
    // pacote confere o endereço) e não deve ir para o endereço anterior.
    if (!user?.isActive || user.email !== payload.email) {
      return;
    }

    await this.emailSender.send(payload.email, {
      template: 'password-reset',
      data: {
        name: user.name,
        url: payload.url,
        expiresAt: formatExpiresAt(expiresAt),
      },
    });
  }
}
