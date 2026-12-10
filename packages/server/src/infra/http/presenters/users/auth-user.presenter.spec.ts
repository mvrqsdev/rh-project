import { sessionResponseSchema } from '@rh/contracts';
import type { Company } from '../../../../domain/companies/enterprise/entities/company';
import { User } from '../../../../domain/users/enterprise/entities/user';
import { UserCompanyList } from '../../../../domain/users/enterprise/entities/user-company-list';
import { makeCompany } from '../../../../../test/factories/make-company';
import { AuthUserPresenter } from './auth-user.presenter';

function byId(...companies: Company[]): Map<string, Company> {
  return new Map(companies.map((company) => [company.id.toString(), company]));
}

describe('AuthUserPresenter', () => {
  it('segue o contrato e não expõe o hash da senha', () => {
    const user = User.create({
      name: 'Maria',
      email: 'maria@empresa.com.br',
      passwordHash: 'hash-secreto',
      isAdmin: true,
    });

    const body = AuthUserPresenter.toHTTP(user, new Map());

    expect(sessionResponseSchema.parse(body)).toEqual({
      user: {
        id: user.id.toString(),
        name: 'Maria',
        email: 'maria@empresa.com.br',
        isAdmin: true,
        companies: [],
      },
    });
    expect(JSON.stringify(body)).not.toContain('hash-secreto');
  });

  it('leva só as empresas ativas, em ordem de nome', () => {
    const beta = makeCompany({ name: 'Beta' });
    const alfa = makeCompany({ name: 'Alfa' });
    const inactive = makeCompany({ name: 'Antiga', isActive: false });
    const user = User.create({
      name: 'Bruno',
      email: 'bruno@empresa.com.br',
      passwordHash: 'hash',
      companies: new UserCompanyList([beta.id, inactive.id, alfa.id]),
    });

    const body = AuthUserPresenter.toHTTP(user, byId(beta, alfa, inactive));

    expect(body.user.companies).toEqual([
      { id: alfa.id.toString(), name: 'Alfa' },
      { id: beta.id.toString(), name: 'Beta' },
    ]);
  });
});
