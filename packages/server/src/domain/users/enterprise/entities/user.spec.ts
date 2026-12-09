import { User } from './user';

describe('User', () => {
  it('normaliza o e-mail: sem espaços nas pontas, minúsculo e em NFC', () => {
    // "é" decomposto (e + acento combinante) vira o caractere único.
    const user = User.create({
      name: '  Maria  ',
      email: '  Maria.José@Exemplo.COM ',
    });

    expect(user.email).toBe('maria.josé@exemplo.com');
    expect(user.name).toBe('Maria');
  });

  it('nasce ativo, sem senha e sem ser administrador', () => {
    const user = User.create({ name: 'Maria', email: 'maria@exemplo.com' });

    expect(user.isActive).toBe(true);
    expect(user.isAdmin).toBe(false);
    expect(user.passwordHash).toBeNull();
    expect(user.updatedAt).toBeNull();
  });

  it('troca o hash da senha e marca a alteração', () => {
    const user = User.create({ name: 'Maria', email: 'maria@exemplo.com' });

    user.changePasswordHash('novo-hash');

    expect(user.passwordHash).toBe('novo-hash');
    expect(user.updatedAt).toBeInstanceOf(Date);
  });
});
