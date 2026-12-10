import {
  type ArgumentsHost,
  BadRequestException,
  Catch,
  type ExceptionFilter,
  PayloadTooLargeException,
} from '@nestjs/common';
import type { Response } from 'express';

// O multer corta o upload acima do limite e o Nest responde 413. Na rota da
// logo, o tamanho é uma regra do cadastro como o tipo: 400 com a mensagem.
@Catch(PayloadTooLargeException)
export class LogoTooLargeFilter implements ExceptionFilter {
  catch(_error: PayloadTooLargeException, host: ArgumentsHost): void {
    const badRequest = new BadRequestException('A logo deve ter até 2 MB.');

    host
      .switchToHttp()
      .getResponse<Response>()
      .status(badRequest.getStatus())
      .json(badRequest.getResponse());
  }
}
