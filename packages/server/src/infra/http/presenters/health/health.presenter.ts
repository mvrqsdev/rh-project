import type { HealthResponse } from '@rh/contracts';

// A resposta é tipada pelo contrato: se o formato mudar no `@rh/contracts`,
// o server para de compilar aqui.
export class HealthPresenter {
  static toHTTP(date: Date = new Date()): HealthResponse {
    return {
      success: true,
      date: date.toISOString(),
    };
  }
}
