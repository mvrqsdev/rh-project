import { Injectable, Logger } from '@nestjs/common';
import { OutboxInbox } from '@nestjs/outbox';
import { Cron, CronExpression } from '@nestjs/schedule';

// Por quanto tempo o inbox lembra que um consumidor já processou uma
// mensagem. É o que impede uma reentrega de enviar o e-mail de novo, então
// precisa cobrir o retry inteiro e o tempo que uma dead letter pode esperar
// até alguém fazer o `requeue` (o requeue mantém o id da mensagem).
export const INBOX_RETENTION = '30d';

// O outbox não apaga nada sozinho: sem esta limpeza, o inbox cresce para
// sempre (um registro por consumidor por mensagem). As dead letters não são
// apagadas aqui: ficam até alguém investigar e fazer `requeue` ou `purge`.
//
// Roda em todas as instâncias: apagar o que já foi apagado não faz mal.
@Injectable()
export class OutboxRetention {
  private readonly logger = new Logger(OutboxRetention.name);

  constructor(private readonly inbox: OutboxInbox) {}

  @Cron(CronExpression.EVERY_DAY_AT_3AM, {
    name: 'outbox-inbox-prune',
    timeZone: 'America/Sao_Paulo',
  })
  async pruneInbox(): Promise<void> {
    const removed = await this.inbox.prune(INBOX_RETENTION);

    this.logger.log(
      `Inbox do outbox: ${removed} registro(s) com mais de ${INBOX_RETENTION} apagado(s).`,
    );
  }
}
