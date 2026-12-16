import { switchActiveCompanyRequestSchema } from '@rh/contracts';
import { dtoParityMismatches } from '../../../../../test/contracts/dto-parity';
import { SwitchActiveCompanyDto } from './switch-active-company.dto';

const COMPANY = '7d444840-9dc0-41e6-8a5c-1b5a6c4a6c2e';

describe('SwitchActiveCompanyDto', () => {
  it('concorda com o contrato switchActiveCompanyRequestSchema', async () => {
    const mismatches = await dtoParityMismatches(
      switchActiveCompanyRequestSchema,
      SwitchActiveCompanyDto,
      {
        valid: [
          { companyId: COMPANY },
          { companyId: COMPANY.toUpperCase() },
          { companyId: COMPANY, extra: true },
        ],
        invalid: [
          {},
          { companyId: '' },
          { companyId: 'abc' },
          { companyId: 123 },
          { companyId: null },
          { companyId: [COMPANY] },
        ],
      },
    );

    expect(mismatches).toEqual([]);
  });
});
