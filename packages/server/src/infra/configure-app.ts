import { ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { EnvService } from './env/env.service';

// Configuração HTTP do app, usada pelo `main.ts` e pelos testes e2e (que
// assim testam o mesmo app que sobe em produção).
export function configureApp(app: NestExpressApplication): void {
  const webUrl = app.get(EnvService).get('WEB_URL');

  // CORS só para o web, com cookies (a sessão vai no cookie).
  app.enableCors({ origin: webUrl, credentials: true });
  // Recusa POST, PUT, PATCH e DELETE vindos de outra origem que não o web
  // (CSRF), em cima do SameSite=Lax do cookie de sessão.
  app.enableCsrfProtection({ trustedOrigins: [webUrl] });
  // Valida o corpo pelos DTOs. `whitelist` descarta os campos fora do DTO,
  // como o schema Zod do contrato faz no web: os dois aceitam o mesmo (veja
  // `test/contracts/dto-parity.ts`). `forbidUnknownValues` (o padrão do
  // class-validator) recusa corpos que não são objeto. `transform` entrega o
  // DTO já convertido (os números da query string viram number).
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidUnknownValues: true,
      transform: true,
    }),
  );
  // Atrás de um proxy (load balancer): `request.ip` é o IP do cliente.
  app.set('trust proxy', 1);
}
