import { Public } from '@nestjs/authentication';
import { Controller, Get } from '@nestjs/common';
import { HealthPresenter } from '../../presenters/health/health.presenter';

@Controller('/health')
export class HealthController {
  // Sem sessão: usada pelo load balancer e pelo monitoramento.
  @Public()
  @Get()
  check() {
    return HealthPresenter.toHTTP();
  }
}
