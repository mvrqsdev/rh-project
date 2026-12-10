import { InMemoryEmailSender } from '../../../../../test/email/in-memory-email-sender';
import { InMemoryUsersRepository } from '../../../../../test/repositories/in-memory-users-repository';
import { User } from '../../enterprise/entities/user';
import {
  PASSWORD_RESET_REQUESTED,
  type PasswordResetRequestedEvent,
} from '../../enterprise/events/password-reset-requested';
import { SendPasswordResetEmailHandler } from './send-password-reset-email.handler';

describe('SendPasswordResetEmailHandler', () => {
  let usersRepository: InMemoryUsersRepository;
  let emailSender: InMemoryEmailSender;
  let sut: SendPasswordResetEmailHandler;
  // 18:00 em Brasília: o link do evento vence às 18:30.
  let now: Date;

  beforeEach(() => {
    usersRepository = new InMemoryUsersRepository();
    emailSender = new InMemoryEmailSender();
    now = new Date('2026-12-09T21:00:00.000Z');
    sut = new SendPasswordResetEmailHandler(
      usersRepository,
      emailSender,
      () => now,
    );
  });

  function event(user: User): PasswordResetRequestedEvent {
    return {
      topic: PASSWORD_RESET_REQUESTED,
      payload: {
        userId: user.id.toString(),
        email: user.email,
        url: 'http://localhost:3000/redefinir-senha?token=abc',
        // 18:30 em Brasília (UTC-3).
        expiresAt: '2026-12-09T21:30:00.000Z',
      },
    };
  }

  it('envia o link para o e-mail do pedido, com o nome e o horário de Brasília', async () => {
    const user = User.create({
      name: 'Maria',
      email: 'maria@exemplo.com',
      passwordHash: 'hashed:senha',
    });
    await usersRepository.create(user);

    await sut.handle(event(user));

    expect(emailSender.sent).toEqual([
      {
        to: 'maria@exemplo.com',
        email: {
          template: 'password-reset',
          data: {
            name: 'Maria',
            url: 'http://localhost:3000/redefinir-senha?token=abc',
            expiresAt: '09/12/2026, 18:30',
          },
        },
      },
    ]);
  });

  it('não envia para um usuário inativado depois do pedido', async () => {
    const user = User.create({
      name: 'Maria',
      email: 'maria@exemplo.com',
      status: 'INACTIVE',
    });
    await usersRepository.create(user);

    await sut.handle(event(user));

    expect(emailSender.sent).toEqual([]);
  });

  it('não envia para o endereço anterior se o admin trocou o e-mail', async () => {
    const user = User.create({
      name: 'Maria',
      email: 'maria@exemplo.com',
      passwordHash: 'hashed:senha',
    });
    await usersRepository.create(user);
    const requested = event(user);
    user.changeEmail('nova@exemplo.com');

    await sut.handle(requested);

    expect(emailSender.sent).toEqual([]);
  });

  it('não envia para um usuário que não existe mais', async () => {
    const user = User.create({
      name: 'Maria',
      email: 'maria@exemplo.com',
      passwordHash: 'hashed:senha',
    });

    await sut.handle(event(user));

    expect(emailSender.sent).toEqual([]);
  });

  it('não envia um link que já venceu (retry depois da validade)', async () => {
    const user = User.create({
      name: 'Maria',
      email: 'maria@exemplo.com',
      passwordHash: 'hashed:senha',
    });
    await usersRepository.create(user);
    now = new Date('2026-12-09T21:30:00.000Z');

    await sut.handle(event(user));

    expect(emailSender.sent).toEqual([]);
  });
});
