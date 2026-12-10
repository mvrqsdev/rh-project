import { UniqueEntityID } from '../../../../core/entities/unique-entity-id';
import {
  FIRST_ACCESS_RESENT,
  USER_CREATED,
} from '../events/first-access-issued';
import { User } from './user';

const issued = (
  token: string,
  expiresAt = new Date('2026-12-12T12:00:00Z'),
) => ({
  token,
  hash: `hash:${token}`,
  expiresAt,
});

function invite(companyIds: UniqueEntityID[] = []): User {
  return User.invite(
    { name: ' Maria ', email: 'Maria@Exemplo.com', isAdmin: false, companyIds },
    issued('t1'),
  );
}

describe('User', () => {
  it('normaliza o e-mail: sem espaços nas pontas, minúsculo e em NFC', () => {
    // "é" decomposto (e + acento combinante) vira o caractere único.
    const user = User.create({
      name: '  Maria  ',
      email: '  Maria.José@Exemplo.COM ',
    });

    expect(user.email).toBe('maria.josé@exemplo.com');
    expect(user.name).toBe('Maria');
  });

  it('sem status, nasce ativo com senha e pendente sem senha', () => {
    const withPassword = User.create({
      name: 'Maria',
      email: 'maria@exemplo.com',
      passwordHash: 'hash',
    });
    const withoutPassword = User.create({
      name: 'Maria',
      email: 'maria@exemplo.com',
    });

    expect(withPassword.status).toBe('ACTIVE');
    expect(withPassword.isActive).toBe(true);
    expect(withoutPassword.status).toBe('PENDING_FIRST_ACCESS');
    expect(withoutPassword.isActive).toBe(false);
    expect(withoutPassword.isAdmin).toBe(false);
    expect(withoutPassword.companyIds).toEqual([]);
    expect(withoutPassword.updatedAt).toBeNull();
  });

  it('troca o hash da senha e marca a alteração', () => {
    const user = User.create({ name: 'Maria', email: 'maria@exemplo.com' });

    user.changePasswordHash('novo-hash');

    expect(user.passwordHash).toBe('novo-hash');
    expect(user.updatedAt).toBeInstanceOf(Date);
  });

  describe('convite (cadastro por um admin)', () => {
    it('nasce pendente, sem senha, com o hash do link e as empresas', () => {
      const company = new UniqueEntityID();
      const user = invite([company]);

      expect(user.status).toBe('PENDING_FIRST_ACCESS');
      expect(user.passwordHash).toBeNull();
      expect(user.name).toBe('Maria');
      expect(user.email).toBe('maria@exemplo.com');
      expect(user.firstAccessToken).toEqual({
        hash: 'hash:t1',
        expiresAt: new Date('2026-12-12T12:00:00Z'),
      });
      expect(user.companyIds).toEqual([company]);
      // Vínculos novos: o repositório insere no create.
      expect(user.companies.getNewItems()).toEqual([]);
    });

    it('gera o UserCreated com o token e o e-mail (só o hash fica no usuário)', () => {
      const user = invite();

      expect(user.domainEvents).toEqual([
        {
          topic: USER_CREATED,
          payload: {
            userId: user.id.toString(),
            email: 'maria@exemplo.com',
            token: 't1',
            expiresAt: '2026-12-12T12:00:00.000Z',
          },
        },
      ]);
    });
  });

  describe('primeiro acesso', () => {
    const now = new Date('2026-12-10T12:00:00Z');

    it('aceita só o link atual, antes de vencer', () => {
      const user = invite();

      expect(user.canCompleteFirstAccess('hash:t1', now)).toBe(true);
      expect(user.canCompleteFirstAccess('hash:outro', now)).toBe(false);
      expect(
        user.canCompleteFirstAccess(
          'hash:t1',
          new Date('2026-12-12T12:00:00Z'),
        ),
      ).toBe(false);
    });

    it('não aceita o link de um usuário desativado', () => {
      const user = invite();
      user.deactivate();

      expect(user.canCompleteFirstAccess('hash:t1', now)).toBe(false);
    });

    it('grava a senha, gasta o link e ativa', () => {
      const user = invite();

      user.completeFirstAccess('hashed:senha');

      expect(user.passwordHash).toBe('hashed:senha');
      expect(user.firstAccessToken).toBeNull();
      expect(user.status).toBe('ACTIVE');
      expect(user.canCompleteFirstAccess('hash:t1', now)).toBe(false);
    });

    it('reenviar troca o link (o anterior deixa de valer) e gera o FirstAccessResent', () => {
      const user = invite();
      user.clearEvents();

      user.resendFirstAccess(issued('t2'));

      expect(user.canCompleteFirstAccess('hash:t1', now)).toBe(false);
      expect(user.canCompleteFirstAccess('hash:t2', now)).toBe(true);
      expect(user.domainEvents).toEqual([
        expect.objectContaining({
          topic: FIRST_ACCESS_RESENT,
          payload: expect.objectContaining({ token: 't2' }) as unknown,
        }),
      ]);
    });

    it('recusa reenviar ou concluir para quem não está pendente (erro de programação)', () => {
      const user = User.create({
        name: 'Maria',
        email: 'maria@exemplo.com',
        passwordHash: 'hash',
      });

      expect(() => user.resendFirstAccess(issued('t2'))).toThrow();
      expect(() => user.completeFirstAccess('x')).toThrow();
    });

    it('trocar o e-mail derruba o link pendente (ele foi para o endereço anterior)', () => {
      const user = invite();

      user.changeEmail(' Nova@Exemplo.com ');

      expect(user.email).toBe('nova@exemplo.com');
      expect(user.firstAccessToken).toBeNull();
    });
  });

  describe('ativar e desativar', () => {
    it('desativa e reativa quem tem senha', () => {
      const user = User.create({
        name: 'Maria',
        email: 'maria@exemplo.com',
        passwordHash: 'hash',
      });

      user.deactivate();
      expect(user.status).toBe('INACTIVE');
      expect(user.isActive).toBe(false);

      user.activate();
      expect(user.status).toBe('ACTIVE');
    });

    it('reativar quem nunca definiu a senha volta para o primeiro acesso, sem o link antigo', () => {
      const user = invite();

      user.deactivate();
      user.activate();

      expect(user.status).toBe('PENDING_FIRST_ACCESS');
      expect(user.firstAccessToken).toBeNull();
    });

    it('ativar quem já está ativo ou pendente não muda nada', () => {
      const user = invite();

      user.activate();

      expect(user.status).toBe('PENDING_FIRST_ACCESS');
      expect(user.updatedAt).toBeNull();
    });
  });

  it('troca as empresas e a lista vigiada guarda a diferença', () => {
    const kept = new UniqueEntityID();
    const removed = new UniqueEntityID();
    const added = new UniqueEntityID();
    const user = invite([kept, removed]);

    user.changeCompanies([kept, added]);

    expect(user.companyIds).toEqual([kept, added]);
    expect(user.companies.getNewItems()).toEqual([added]);
    expect(user.companies.getRemovedItems()).toEqual([removed]);
  });
});
