import {
  type ArgumentsHost,
  Catch,
  ConflictException,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Response } from 'express';
import { ConcurrentUpdateError } from '../../../core/errors/errors/concurrent-update-error';

// O repositório recusa o save quando outra requisição alterou o registro
// desde a leitura, lançando `ConcurrentUpdateError`. Vale para qualquer rota:
// 409, e o cliente lê de novo e repete.
@Catch(ConcurrentUpdateError)
export class ConcurrentUpdateErrorFilter implements ExceptionFilter {
  catch(error: ConcurrentUpdateError, host: ArgumentsHost): void {
    const conflict = new ConflictException(error.message);

    host
      .switchToHttp()
      .getResponse<Response>()
      .status(conflict.getStatus())
      .json(conflict.getResponse());
  }
}
