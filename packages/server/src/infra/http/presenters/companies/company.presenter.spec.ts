import { companySchema } from '@rh/contracts';
import { makeCompany } from '../../../../../test/factories/make-company';
import { CompanyPresenter } from './company.presenter';

describe('CompanyPresenter', () => {
  it('segue o contrato, com o CNPJ sem máscara', () => {
    const company = makeCompany({ name: 'Acme' });

    const body = CompanyPresenter.toHTTP(
      company,
      'https://storage.test/logo.png?assinatura',
    );

    expect(companySchema.parse(body)).toEqual({
      id: company.id.toString(),
      name: 'Acme',
      cnpj: company.cnpj.value,
      logoUrl: 'https://storage.test/logo.png?assinatura',
      isActive: true,
      createdAt: company.createdAt.toISOString(),
      updatedAt: null,
    });
  });

  it('sem logo, logoUrl é null', () => {
    expect(CompanyPresenter.toHTTP(makeCompany(), null).logoUrl).toBeNull();
  });
});
