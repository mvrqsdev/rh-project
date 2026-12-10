import { userSchema } from '@rh/contracts';
import { makeCompany } from '../../../../../test/factories/make-company';
import { User } from '../../../../domain/users/enterprise/entities/user';
import { toDomainUserStatus, UserPresenter } from './user.presenter';

describe('UserPresenter', () => {
  it('segue o contrato, com as empresas em ordem de nome e sem segredos', () => {
    const beta = makeCompany({ name: 'Beta' });
    const alfa = makeCompany({ name: 'Alfa', isActive: false });
    const user = User.invite(
      {
        name: 'Maria',
        email: 'maria@exemplo.com',
        isAdmin: true,
        companyIds: [beta.id, alfa.id],
      },
      { token: 't', hash: 'hash-do-link', expiresAt: new Date() },
    );
    const companies = new Map(
      [alfa, beta].map((company) => [company.id.toString(), company]),
    );

    const dto = UserPresenter.toHTTP(user, companies);

    expect(userSchema.parse(dto)).toEqual(dto);
    expect(dto.status).toBe('pending');
    expect(dto.companies).toEqual([
      { id: alfa.id.toString(), name: 'Alfa', isActive: false },
      { id: beta.id.toString(), name: 'Beta', isActive: true },
    ]);
    expect(JSON.stringify(dto)).not.toContain('hash-do-link');
  });

  it('converte o status do contrato para o do domínio', () => {
    expect(toDomainUserStatus('pending')).toBe('PENDING_FIRST_ACCESS');
    expect(toDomainUserStatus('active')).toBe('ACTIVE');
    expect(toDomainUserStatus('inactive')).toBe('INACTIVE');
  });
});
