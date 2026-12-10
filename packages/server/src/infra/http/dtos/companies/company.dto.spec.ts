import {
  changeCompanyStatusRequestSchema,
  companyRequestSchema,
  listCompaniesQuerySchema,
  MAX_CNPJ_LENGTH,
  MAX_COMPANIES_PAGE,
  MAX_COMPANIES_PER_PAGE,
  MAX_COMPANY_NAME_LENGTH,
} from '@rh/contracts';
import { dtoParityMismatches } from '../../../../../test/contracts/dto-parity';
import { ChangeCompanyStatusDto } from './change-company-status.dto';
import { CompanyDto } from './company.dto';
import { ListCompaniesQueryDto } from './list-companies-query.dto';

const CNPJ = '12.345.678/0001-95';

describe('CompanyDto', () => {
  it('concorda com o contrato companyRequestSchema', async () => {
    const mismatches = await dtoParityMismatches(
      companyRequestSchema,
      CompanyDto,
      {
        valid: [
          { name: 'Acme', cnpj: CNPJ },
          { name: ' Acme ', cnpj: '12345678000195' },
          {
            name: 'x'.repeat(MAX_COMPANY_NAME_LENGTH),
            cnpj: '12.ABC.345/01DE-35',
          },
          // O formato do CNPJ é do domínio: o contrato só limita o tamanho.
          { name: 'Acme', cnpj: '1' },
          { name: 'Acme', cnpj: CNPJ, extra: true },
        ],
        invalid: [
          {},
          { name: 'Acme' },
          { cnpj: CNPJ },
          { name: '', cnpj: CNPJ },
          { name: '   ', cnpj: CNPJ },
          { name: 'x'.repeat(MAX_COMPANY_NAME_LENGTH + 1), cnpj: CNPJ },
          { name: 'Acme', cnpj: '' },
          { name: 'Acme', cnpj: '1'.repeat(MAX_CNPJ_LENGTH + 1) },
          { name: 42, cnpj: CNPJ },
          { name: 'Acme', cnpj: 12345678000195 },
        ],
      },
    );

    expect(mismatches).toEqual([]);
  });
});

describe('ChangeCompanyStatusDto', () => {
  it('concorda com o contrato changeCompanyStatusRequestSchema', async () => {
    const mismatches = await dtoParityMismatches(
      changeCompanyStatusRequestSchema,
      ChangeCompanyStatusDto,
      {
        valid: [{ isActive: true }, { isActive: false }],
        invalid: [
          {},
          { isActive: 'true' },
          { isActive: 1 },
          { isActive: null },
        ],
      },
    );

    expect(mismatches).toEqual([]);
  });
});

describe('ListCompaniesQueryDto', () => {
  it('concorda com o contrato listCompaniesQuerySchema', async () => {
    const mismatches = await dtoParityMismatches(
      listCompaniesQuerySchema,
      ListCompaniesQueryDto,
      {
        // Como chega da query string: tudo texto.
        valid: [
          {},
          { page: '1', perPage: '20' },
          {
            page: String(MAX_COMPANIES_PAGE),
            perPage: String(MAX_COMPANIES_PER_PAGE),
          },
          { name: 'acme', status: 'active' },
          { status: 'inactive' },
          { name: '' },
        ],
        invalid: [
          { page: '0' },
          { page: '-1' },
          { page: '1.5' },
          { page: 'abc' },
          { page: '' },
          { page: String(MAX_COMPANIES_PAGE + 1) },
          { perPage: '0' },
          { perPage: String(MAX_COMPANIES_PER_PAGE + 1) },
          { name: 'x'.repeat(MAX_COMPANY_NAME_LENGTH + 1) },
          { status: 'todas' },
          { status: 'ACTIVE' },
        ],
      },
    );

    expect(mismatches).toEqual([]);
  });
});
