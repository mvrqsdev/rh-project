import { Injectable } from '@nestjs/common';
import { OnOutboxMessage, type OutboxHandlerContext } from '@nestjs/outbox';
import { SendPasswordResetEmailHandler } from '../../domain/users/application/handlers/send-password-reset-email.handler';
import {
  PASSWORD_RESET_REQUESTED,
  type PasswordResetRequestedEvent,
} from '../../domain/users/enterprise/events/password-reset-requested';
import { deliverToHandler } from '../events/outbox-delivery';

@Injectable()
export class OnPasswordResetRequested {
  constructor(private readonly handler: SendPasswordResetEmailHandler) {}

  // Não mude o nome do consumidor: ele identifica o handler no inbox.
  @OnOutboxMessage(PASSWORD_RESET_REQUESTED, {
    consumer: 'users.send-password-reset-email',
  })
  handle(
    payload: PasswordResetRequestedEvent['payload'],
    context: OutboxHandlerContext,
  ): Promise<void> {
    return deliverToHandler(this.handler, payload, context);
  }
}
