import {
  COMPANY_LOGO_CONTENT_TYPES,
  MAX_COMPANIES_PAGE,
  MAX_COMPANIES_PER_PAGE,
  MAX_COMPANY_LOGO_BYTES,
  MAX_COMPANY_NAME_LENGTH,
} from '@rh/contracts';
import { MAX_COMPANY_NAME_LENGTH as DOMAIN_MAX_NAME } from '../../../../domain/companies/application/services/errors/invalid-company-name-error';
import {
  MAX_COMPANIES_PAGE as DOMAIN_MAX_PAGE,
  MAX_COMPANIES_PER_PAGE as DOMAIN_MAX_PER_PAGE,
} from '../../../../domain/companies/application/services/list-companies.service';
import {
  LOGO_CONTENT_TYPES as DOMAIN_LOGO_TYPES,
  MAX_LOGO_BYTES as DOMAIN_MAX_LOGO_BYTES,
} from '../../../../domain/companies/application/services/upload-company-logo.service';

// O domínio não importa o `@rh/contracts`: os limites ficam escritos nos
// dois. Este teste falha se um mudar sem o outro.
describe('limites de empresa: contrato e domínio', () => {
  it('são os mesmos', () => {
    expect(MAX_COMPANY_NAME_LENGTH).toBe(DOMAIN_MAX_NAME);
    expect(MAX_COMPANIES_PAGE).toBe(DOMAIN_MAX_PAGE);
    expect(MAX_COMPANIES_PER_PAGE).toBe(DOMAIN_MAX_PER_PAGE);
    expect(MAX_COMPANY_LOGO_BYTES).toBe(DOMAIN_MAX_LOGO_BYTES);
    expect([...COMPANY_LOGO_CONTENT_TYPES].sort()).toEqual(
      [...DOMAIN_LOGO_TYPES].sort(),
    );
  });
});
