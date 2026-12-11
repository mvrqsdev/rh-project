import { Injectable } from '@nestjs/common';
import { OnOutboxMessage, type OutboxHandlerContext } from '@nestjs/outbox';
import { SendFirstAccessEmailHandler } from '../../domain/users/application/handlers/send-first-access-email.handler';
import {
  FIRST_ACCESS_RESENT,
  type FirstAccessResentEvent,
  USER_CREATED,
  type UserCreatedEvent,
} from '../../domain/users/enterprise/events/first-access-issued';
import { deliverToHandler } from '../events/outbox-delivery';

// Os dois eventos mandam o mesmo e-mail (o link de primeiro acesso).
@Injectable()
export class OnFirstAccessIssued {
  constructor(private readonly handler: SendFirstAccessEmailHandler) {}

  // Não mude o nome dos consumidores: eles identificam o handler no inbox.
  @OnOutboxMessage(USER_CREATED, {
    consumer: 'users.send-first-access-email.created',
  })
  onUserCreated(
    payload: UserCreatedEvent['payload'],
    context: OutboxHandlerContext,
  ): Promise<void> {
    return deliverToHandler(this.handler, payload, context);
  }

  @OnOutboxMessage(FIRST_ACCESS_RESENT, {
    consumer: 'users.send-first-access-email.resent',
  })
  onFirstAccessResent(
    payload: FirstAccessResentEvent['payload'],
    context: OutboxHandlerContext,
  ): Promise<void> {
    return deliverToHandler(this.handler, payload, context);
  }
}
