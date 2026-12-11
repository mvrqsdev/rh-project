import type { EventHandler } from '../../../../core/events/event-handler';
import type { EmailSender } from '../../../shared/application/email/email-sender';
import { formatExpiresAt } from '../../../shared/application/email/format-expires-at';
import type { FirstAccessIssuedEvent } from '../../enterprise/events/first-access-issued';
import type { TokenGenerator } from '../cryptography/token-generator';
import type { UsersRepository } from '../repositories/users-repository';

// Envia o link de primeiro acesso, no cadastro e nos reenvios. Só envia o
// link que ainda vale: nada sai se, enquanto o envio esperava (SMTP fora do
// ar, por exemplo), o usuário já definiu a senha, foi desativado, teve o
// e-mail trocado, recebeu um link mais novo ou o link venceu. O e-mail só
// levaria a um erro.
export class SendFirstAccessEmailHandler implements EventHandler<FirstAccessIssuedEvent> {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly emailSender: EmailSender,
    private readonly tokenGenerator: TokenGenerator,
    /** A página do web que recebe o token (`?token=`). */
    private readonly firstAccessUrl: (token: string) => string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async handle({ payload }: FirstAccessIssuedEvent): Promise<void> {
    const expiresAt = new Date(payload.expiresAt);
    if (expiresAt <= this.now()) {
      return;
    }

    const user = await this.usersRepository.findById(payload.userId);
    if (
      !user ||
      user.status !== 'PENDING_FIRST_ACCESS' ||
      user.email !== payload.email ||
      user.firstAccessToken?.hash !== this.tokenGenerator.hash(payload.token)
    ) {
      return;
    }

    await this.emailSender.send(payload.email, {
      template: 'first-access',
      data: {
        name: user.name,
        url: this.firstAccessUrl(payload.token),
        expiresAt: formatExpiresAt(expiresAt),
      },
    });
  }
}
