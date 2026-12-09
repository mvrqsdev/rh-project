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
  // Atrás de um proxy (load balancer): `request.ip` é o IP do cliente.
  app.set('trust proxy', 1);
}
