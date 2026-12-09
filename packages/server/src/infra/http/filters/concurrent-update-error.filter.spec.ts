import type { ArgumentsHost } from '@nestjs/common';
import { ConcurrentUpdateError } from '../../../core/errors/errors/concurrent-update-error';
import { ConcurrentUpdateErrorFilter } from './concurrent-update-error.filter';

describe('ConcurrentUpdateErrorFilter', () => {
  it('responde 409 com a mensagem do erro', () => {
    const response = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    const host = {
      switchToHttp: () => ({ getResponse: () => response }),
    } as unknown as ArgumentsHost;

    new ConcurrentUpdateErrorFilter().catch(new ConcurrentUpdateError(), host);

    expect(response.status).toHaveBeenCalledWith(409);
    expect(response.json).toHaveBeenCalledWith({
      statusCode: 409,
      error: 'Conflict',
      message: 'O registro foi alterado por outra operação. Tente de novo.',
    });
  });
});
