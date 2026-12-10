import { FakeTokenGenerator } from '../../../../../test/cryptography/fake-token-generator';
import { InMemoryEmailSender } from '../../../../../test/email/in-memory-email-sender';
import { InMemoryUsersRepository } from '../../../../../test/repositories/in-memory-users-repository';
import { User } from '../../enterprise/entities/user';
import {
  FIRST_ACCESS_RESENT,
  USER_CREATED,
  type UserCreatedEvent,
} from '../../enterprise/events/first-access-issued';
import { SendFirstAccessEmailHandler } from './send-first-access-email.handler';

describe('SendFirstAccessEmailHandler', () => {
  let users: InMemoryUsersRepository;
  let emailSender: InMemoryEmailSender;
  let sut: SendFirstAccessEmailHandler;
  let now: Date;
  let user: User;

  beforeEach(async () => {
    users = new InMemoryUsersRepository();
    emailSender = new InMemoryEmailSender();
    // 09:00 em Brasília; o link vence em 12/12, 09:00.
    now = new Date('2026-12-10T12:00:00.000Z');
    sut = new SendFirstAccessEmailHandler(
      users,
      emailSender,
      new FakeTokenGenerator(),
      (token) => `http://localhost:3000/primeiro-acesso?token=${token}`,
      () => now,
    );
    user = User.invite(
      {
        name: 'Maria',
        email: 'maria@exemplo.com',
        isAdmin: false,
        companyIds: [],
      },
      {
        token: 't1',
        hash: 'hash:t1',
        expiresAt: new Date('2026-12-12T12:00:00.000Z'),
      },
    );
    await users.create(user);
  });

  const created = (): UserCreatedEvent => ({
    topic: USER_CREATED,
    payload: users.outbox.ofTopic(USER_CREATED)[0]
      .payload as UserCreatedEvent['payload'],
  });

  it('envia o link para o e-mail do usuário, com o nome e o horário de Brasília', async () => {
    await sut.handle(created());

    expect(emailSender.sent).toEqual([
      {
        to: 'maria@exemplo.com',
        email: {
          template: 'first-access',
          data: {
            name: 'Maria',
            url: 'http://localhost:3000/primeiro-acesso?token=t1',
            expiresAt: '12/12/2026, 09:00',
          },
        },
      },
    ]);
  });

  it('não envia um link substituído por um reenvio, só o novo', async () => {
    user.resendFirstAccess({
      token: 't2',
      hash: 'hash:t2',
      expiresAt: new Date('2026-12-12T13:00:00.000Z'),
    });
    await users.save(user);

    await sut.handle(created());
    await users.outbox.deliver(FIRST_ACCESS_RESENT, sut);

    expect(emailSender.sent.map((sent) => sent.email.data)).toEqual([
      expect.objectContaining({
        url: 'http://localhost:3000/primeiro-acesso?token=t2',
      }),
    ]);
  });

  it('não envia depois do primeiro acesso, para usuário desativado ou com e-mail trocado', async () => {
    const event = created();

    user.changeEmail('outra@exemplo.com');
    await sut.handle(event);

    user.deactivate();
    await sut.handle(event);

    user.activate();
    user.completeFirstAccess('hash');
    await sut.handle(event);

    expect(emailSender.sent).toEqual([]);
  });

  it('não envia um link que venceu enquanto o envio era tentado de novo', async () => {
    now = new Date('2026-12-12T12:00:00.000Z');

    await sut.handle(created());

    expect(emailSender.sent).toEqual([]);
  });

  it('não envia para um usuário que não existe mais', async () => {
    users.items.length = 0;

    await sut.handle(created());

    expect(emailSender.sent).toEqual([]);
  });
});
