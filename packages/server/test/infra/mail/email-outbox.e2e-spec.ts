import { randomUUID } from 'node:crypto';
import { Injectable, Module } from '@nestjs/common';
import {
  InMemoryMailTransport,
  MailConnectionError,
  MailSmtpError,
  MailTransport,
} from '@nestjs/mail';
import {
  OnOutboxMessage,
  Outbox,
  OutboxDeadLetters,
  OutboxRelay,
  type OutboxHandlerContext,
} from '@nestjs/outbox';
import { Test } from '@nestjs/testing';
import { Client } from 'pg';
import { AggregateRoot } from '../../../src/core/entities/aggregate-root';
import type { DomainEvent } from '../../../src/core/events/domain-event';
import type { EventHandler } from '../../../src/core/events/event-handler';
import { EmailSender } from '../../../src/domain/shared/application/email/email-sender';
import { AppModule } from '../../../src/infra/app.module';
import {
  AggregateTransaction,
  type PrismaTransaction,
} from '../../../src/infra/database/prisma/aggregate-transaction';
import { PrismaService } from '../../../src/infra/database/prisma/prisma.service';
import { deliverToHandler } from '../../../src/infra/events/outbox-delivery';
import { EmailModule } from '../../../src/infra/mail/email.module';
import { TestEmailMail } from '../../../src/infra/mail/mails/test-email.mail';

// O fluxo completo, como os contextos vão usar: o agregado gera um evento, o
// repositório grava agregado + evento numa transação, o relay entrega ao
// consumidor, e o handler do `application` envia o e-mail pelo EmailSender.
//
// O relay não roda sozinho nos testes (OUTBOX_RELAY=off): cada teste chama
// `relay.runOnce()`. Os e2e dividem o banco, então o relay também pega
// mensagens de outros arquivos (sem consumidor aqui, elas só são adiadas).
// Por isso os testes olham só as mensagens da própria `key`.

const TOPIC = 'tests.email-requested';
type EmailRequested = DomainEvent<typeof TOPIC, { to: string; name: string }>;

// Agregado mínimo, só para gerar o evento.
class EmailRequest extends AggregateRoot<{ to: string }> {
  static create(to: string, name = 'Maria'): EmailRequest {
    const request = new EmailRequest({ to });
    request.addDomainEvent({ topic: TOPIC, payload: { to, name } });
    return request;
  }
}

// Handler do `application`: só conhece o EmailSender.
class SendRequestedEmail implements EventHandler<EmailRequested> {
  constructor(private readonly emailSender: EmailSender) {}

  handle({ payload }: EmailRequested): Promise<void> {
    return this.emailSender.send(payload.to, {
      template: 'test-email',
      data: { name: payload.name },
    });
  }
}

// Consumidor da infra: liga o handler ao outbox.
// A regra só procura módulos em `src/`; este é registrado logo abaixo.
// eslint-disable-next-line @darraghor/nestjs-typed/injectable-should-be-provided
@Injectable()
class OnEmailRequested {
  constructor(private readonly handler: SendRequestedEmail) {}

  @OnOutboxMessage(TOPIC, { consumer: 'tests.send-requested-email' })
  handle(
    payload: EmailRequested['payload'],
    context: OutboxHandlerContext,
  ): Promise<void> {
    return deliverToHandler(this.handler, payload, context);
  }
}

@Module({
  imports: [EmailModule],
  providers: [
    {
      provide: SendRequestedEmail,
      inject: [EmailSender],
      useFactory: (emailSender: EmailSender) =>
        new SendRequestedEmail(emailSender),
    },
    OnEmailRequested,
  ],
})
class EmailRequestedModule {}

const MAILPIT_URL = process.env.TEST_MAILPIT_URL || 'http://localhost:8025';

function uniqueAddress(): string {
  return `e2e-${randomUUID()}@rh.test`;
}

describe('E-mail pelo outbox (e2e)', () => {
  // O backoff do retry usa o relógio do relay (`Date.now`). Para não esperar
  // de verdade, os testes adiantam o relógio.
  const realNow = Date.now.bind(Date);
  let clockOffset = 0;

  function advanceClock(ms: number): void {
    clockOffset += ms;
  }

  beforeEach(() => {
    jest.spyOn(Date, 'now').mockImplementation(() => realNow() + clockOffset);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  async function boot(mailbox?: InMemoryMailTransport) {
    let builder = Test.createTestingModule({
      imports: [AppModule, EmailRequestedModule],
    });
    if (mailbox) {
      builder = builder.overrideProvider(MailTransport).useValue(mailbox);
    }
    const moduleRef = await builder.compile();
    const app = moduleRef.createNestApplication();
    await app.init();

    return {
      app,
      relay: moduleRef.get(OutboxRelay),
      outbox: moduleRef.get<Outbox<PrismaTransaction>>(Outbox),
      deadLetters: moduleRef.get(OutboxDeadLetters),
      prisma: moduleRef.get(PrismaService),
      aggregateTransaction: moduleRef.get(AggregateTransaction),
    };
  }

  describe('com o InMemoryMailTransport', () => {
    const mailbox = new InMemoryMailTransport();
    let ctx: Awaited<ReturnType<typeof boot>> | undefined;

    beforeAll(async () => {
      ctx = await boot(mailbox);
    });

    afterAll(async () => {
      await ctx?.app.close();
    });

    beforeEach(() => {
      mailbox.clear();
    });

    function save(request: EmailRequest): Promise<void> {
      return ctx!.aggregateTransaction.run(
        request,
        (tx) => tx.$queryRaw`SELECT 1`,
      );
    }

    async function pendingIds(key: string): Promise<string[]> {
      const rows = await ctx!.prisma.$queryRawUnsafe<{ id: string }[]>(
        'SELECT id FROM nest_outbox.messages WHERE key = $1',
        key,
      );
      return rows.map((row) => row.id);
    }

    it('entrega o e-mail do evento de domínio depois do commit', async () => {
      const to = uniqueAddress();
      const request = EmailRequest.create(to, 'Maria');

      await save(request);
      mailbox.assertNotSent({ to });
      await ctx!.relay.runOnce();

      const mail = mailbox.assertSent({ to, mail: TestEmailMail });
      expect(mail.subject).toBe('E-mail de teste do RH');
      expect(mail.html).toContain('Olá, Maria.');
      expect(await pendingIds(request.id.toString())).toEqual([]);
    });

    it('não envia nada se a transação do agregado der rollback', async () => {
      const to = uniqueAddress();
      const request = EmailRequest.create(to);

      await expect(
        ctx!.aggregateTransaction.run(request, async (tx) => {
          await tx.$queryRaw`SELECT 1`;
          throw new Error('falha depois de gravar');
        }),
      ).rejects.toThrow('falha depois de gravar');
      await ctx!.relay.runOnce();

      mailbox.assertNotSent({ to });
      expect(await pendingIds(request.id.toString())).toEqual([]);
    });

    it('com o SMTP fora do ar, tenta de novo e envia quando ele volta', async () => {
      const to = uniqueAddress();
      const request = EmailRequest.create(to);
      await save(request);

      mailbox.failNext(
        new MailConnectionError('connect ECONNREFUSED 127.0.0.1:1025', {
          permanent: false,
        }),
      );
      await ctx!.relay.runOnce();

      mailbox.assertNotSent({ to });
      expect(await pendingIds(request.id.toString())).toHaveLength(1);

      // Antes do backoff, a mensagem não é pega de novo.
      await ctx!.relay.runOnce();
      mailbox.assertNotSent({ to });

      advanceClock(60_000);
      await ctx!.relay.runOnce();

      mailbox.assertSent({ to });
      expect(await pendingIds(request.id.toString())).toEqual([]);
    });

    it('esgotadas as tentativas, vai para dead letter, e o requeue envia', async () => {
      const to = uniqueAddress();
      const request = EmailRequest.create(to);
      const key = request.id.toString();
      await save(request);

      for (let attempt = 1; attempt <= 12; attempt++) {
        mailbox.failNext(
          new MailConnectionError('SMTP fora do ar', { permanent: false }),
        );
        await ctx!.relay.runOnce();
        // Mais que o maior backoff (10 min).
        advanceClock(11 * 60_000);
      }

      mailbox.assertNotSent({ to });
      expect(await pendingIds(key)).toEqual([]);
      const [deadLetter] = await ctx!.deadLetters.list({ key });
      expect(deadLetter).toMatchObject({
        topic: TOPIC,
        reason: 'exhausted',
        attempts: 12,
        payload: { to, name: 'Maria' },
      });

      expect(await ctx!.deadLetters.requeue(deadLetter.id)).toBe(1);
      await ctx!.relay.runOnce();

      mailbox.assertSent({ to });
      expect(await ctx!.deadLetters.list({ key })).toEqual([]);
    });

    it('um erro permanente do provedor vai direto para dead letter', async () => {
      const to = uniqueAddress();
      const request = EmailRequest.create(to);
      const key = request.id.toString();
      await save(request);

      mailbox.failNext(
        new MailSmtpError('RCPT TO', { code: 550, text: 'User unknown' }),
      );
      await ctx!.relay.runOnce();

      mailbox.assertNotSent({ to });
      const [deadLetter] = await ctx!.deadLetters.list({ key });
      expect(deadLetter).toMatchObject({ reason: 'rejected', attempts: 1 });

      await ctx!.deadLetters.purge(deadLetter.id);
    });

    it('a reentrega da mesma mensagem não gera um segundo e-mail', async () => {
      const to = uniqueAddress();
      const request = EmailRequest.create(to);
      const key = request.id.toString();
      await save(request);
      const [id] = await pendingIds(key);

      await ctx!.relay.runOnce();
      mailbox.assertSent({ to });

      // A mesma mensagem (mesmo id) chega de novo, como numa reentrega.
      await ctx!.prisma.$transaction(async (tx) => {
        await ctx!.outbox.add(tx, {
          id,
          topic: TOPIC,
          payload: { to, name: 'Maria' },
          key,
        });
      });
      await ctx!.relay.runOnce();

      expect(await pendingIds(key)).toEqual([]);
      expect(mailbox.filter({ to })).toHaveLength(1);
    });
  });

  describe('com o SMTP do Mailpit', () => {
    let ctx: Awaited<ReturnType<typeof boot>> | undefined;

    beforeAll(async () => {
      ctx = await boot();
    });

    afterAll(async () => {
      await ctx?.app.close();
    });

    interface MailpitSummary {
      ID: string;
      MessageID: string;
      Subject: string;
    }

    async function findInMailpit(to: string): Promise<MailpitSummary[]> {
      const url = new URL('/api/v1/search', MAILPIT_URL);
      url.searchParams.set('query', `to:"${to}"`);
      const response = await fetch(url);
      const body = (await response.json()) as { messages: MailpitSummary[] };
      return body.messages;
    }

    it('o e-mail chega no Mailpit, entregue pelo relay', async () => {
      const to = uniqueAddress();
      const request = EmailRequest.create(to, 'João');

      await ctx!.aggregateTransaction.run(
        request,
        (tx) => tx.$queryRaw`SELECT 1`,
      );
      await ctx!.relay.runOnce();

      const messages = await findInMailpit(to);
      expect(messages).toHaveLength(1);
      expect(messages[0].Subject).toBe('E-mail de teste do RH');

      const response = await fetch(
        new URL(`/api/v1/message/${messages[0].ID}`, MAILPIT_URL),
      );
      const message = (await response.json()) as { HTML: string };
      expect(message.HTML).toContain('Olá, João.');

      await fetch(new URL('/api/v1/messages', MAILPIT_URL), {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ IDs: [messages[0].ID] }),
      });
    });
  });

  describe('no desligamento (SIGTERM)', () => {
    const SLOW_TOPIC = 'tests.slow-work-requested';

    class SlowRequest extends AggregateRoot<Record<string, never>> {
      static create(): SlowRequest {
        const request = new SlowRequest({});
        request.addDomainEvent({ topic: SLOW_TOPIC, payload: {} });
        return request;
      }
    }

    it('termina a entrega em andamento antes de desconectar o banco', async () => {
      let handlerStarted!: () => void;
      const started = new Promise<void>((resolve) => {
        handlerStarted = resolve;
      });
      let releaseHandler!: () => void;
      const released = new Promise<void>((resolve) => {
        releaseHandler = resolve;
      });

      const steps: string[] = [];

      // Registrado no SlowWorkModule, logo abaixo (a regra só olha `src/`).
      // eslint-disable-next-line @darraghor/nestjs-typed/injectable-should-be-provided
      @Injectable()
      class OnSlowWorkRequested {
        @OnOutboxMessage(SLOW_TOPIC, { consumer: 'tests.slow-work' })
        async handle(): Promise<void> {
          handlerStarted();
          await released;
          steps.push('entrega terminou');
        }
      }

      @Module({ providers: [OnSlowWorkRequested] })
      class SlowWorkModule {}

      const moduleRef = await Test.createTestingModule({
        imports: [AppModule, SlowWorkModule],
      }).compile();
      const app = moduleRef.createNestApplication();
      await app.init();

      const prisma = moduleRef.get(PrismaService);
      const disconnect = prisma.$disconnect.bind(prisma);
      jest.spyOn(prisma, '$disconnect').mockImplementation(() => {
        steps.push('prisma desconectou');
        return disconnect();
      });

      const request = SlowRequest.create();
      const key = request.id.toString();
      await moduleRef
        .get(AggregateTransaction)
        .run(request, (tx) => tx.$queryRaw`SELECT 1`);

      const run = moduleRef.get(OutboxRelay).runOnce();
      await started;

      // O app começa a fechar com a entrega em andamento, como num SIGTERM.
      const closing = app.close();
      await new Promise((resolve) => setTimeout(resolve, 200));
      releaseHandler();
      await closing;
      await run;

      // O banco só fecha depois que o relay termina a entrega. Antes, o
      // Prisma reabria a conexão para o relay, e ela ficava aberta.
      expect(steps).toEqual(['entrega terminou', 'prisma desconectou']);

      // E o relay marcou a mensagem como entregue.
      const client = new Client({ connectionString: process.env.DATABASE_URL });
      await client.connect();
      try {
        const { rows } = await client.query(
          'SELECT id FROM nest_outbox.messages WHERE key = $1',
          [key],
        );
        expect(rows).toEqual([]);
      } finally {
        await client.end();
      }
    });
  });
});
