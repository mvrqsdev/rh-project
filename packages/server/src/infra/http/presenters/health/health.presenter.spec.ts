import { healthResponseSchema } from '@rh/contracts';
import { HealthPresenter } from './health.presenter';

describe('HealthPresenter', () => {
  it('monta a resposta no formato do contrato', () => {
    const body = HealthPresenter.toHTTP(new Date('2026-12-09T15:00:00.000Z'));

    expect(healthResponseSchema.parse(body)).toEqual({
      success: true,
      date: '2026-12-09T15:00:00.000Z',
    });
  });
});
