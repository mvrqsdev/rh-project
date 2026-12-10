import { Module } from '@nestjs/common';
import { OutboxModule } from '@nestjs/outbox';
import { EnvModule } from '../env/env.module';
import { EnvService } from '../env/env.service';
import { outboxOptions } from './outbox-options';
import { OutboxRetention } from './outbox-retention';

// Outbox (global): `Outbox`, `OutboxRelay`, `OutboxDeadLetters` e
// `OutboxInbox` podem ser injetados em qualquer módulo. Os consumidores
// (`@OnOutboxMessage`) ficam no módulo de cada contexto.
@Module({
  imports: [
    OutboxModule.forRootAsync({
      imports: [EnvModule],
      inject: [EnvService],
      useFactory: (env: EnvService) =>
        outboxOptions({ OUTBOX_RELAY: env.get('OUTBOX_RELAY') }),
    }),
  ],
  providers: [OutboxRetention],
})
export class EventsModule {}
