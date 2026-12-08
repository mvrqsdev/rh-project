import { Injectable } from '@nestjs/common';
import { Outbox } from '@nestjs/outbox';
import type { AggregateRoot } from '../../../core/entities/aggregate-root';
import type { Prisma } from './generated/client';
import { PrismaService } from './prisma.service';

export type PrismaTransaction = Prisma.TransactionClient;

// Grava um agregado e os eventos de domínio dele numa transação só. Todo
// repositório Prisma de agregado salva por aqui:
//
//   await this.aggregateTransaction.run(company, (tx) =>
//     tx.company.create({ data: PrismaCompanyMapper.toPrisma(company) }),
//   );
//
// Os eventos vão para o outbox (`@nestjs/outbox`) com o id do agregado como
// `key`, o que mantém a ordem de entrega dos eventos de um mesmo agregado. Se
// a transação falhar, nada é gravado e os eventos continuam no agregado.
// Depois do commit, os eventos gravados saem do agregado e o relay é acordado.
// Um evento que o agregado gerar durante o save (sem esperar o save terminar)
// não entra nesta transação: fica no agregado para o próximo save.
@Injectable()
export class AggregateTransaction {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: Outbox<PrismaTransaction>,
  ) {}

  async run(
    aggregate: AggregateRoot<unknown>,
    write: (tx: PrismaTransaction) => Promise<unknown>,
  ): Promise<void> {
    // Cópia: os eventos gerados a partir daqui ficam para o próximo save.
    const events = [...aggregate.domainEvents];

    // A forma interativa (callback): a forma em array não funciona com o outbox.
    await this.prisma.$transaction(async (tx) => {
      await write(tx);

      if (events.length > 0) {
        await this.outbox.add(
          tx,
          events.map((event) => ({
            topic: event.topic,
            payload: event.payload,
            key: aggregate.id.toString(),
          })),
        );
      }
    });

    if (events.length > 0) {
      aggregate.clearEvents(events);
      this.outbox.notify();
    }
  }
}
