import { UniqueEntityID } from '../../../../core/entities/unique-entity-id';
import { Company } from './company';
import { Cnpj } from './value-objects/cnpj';

const CNPJ = Cnpj.fromTrusted('11222333000181');

describe('Company', () => {
  it('cria a empresa com id novo e data de criação', () => {
    const before = new Date();

    const company = Company.create({
      name: 'Acme Ltda',
      cnpj: CNPJ,
    });

    expect(company.id).toBeInstanceOf(UniqueEntityID);
    expect(company.name).toBe('Acme Ltda');
    expect(company.cnpj).toBe(CNPJ);
    expect(company.createdAt.getTime()).toBeGreaterThanOrEqual(
      before.getTime(),
    );
    expect(company.updatedAt).toBeNull();
  });

  it('mantém o id e as datas recebidos ao reconstruir do banco', () => {
    const id = new UniqueEntityID('0b8f1c1e-1d1a-4c55-9f53-7e5b8f2f3c10');
    const createdAt = new Date('2026-01-01T10:00:00.000Z');
    const updatedAt = new Date('2026-02-01T10:00:00.000Z');

    const company = Company.create(
      { name: 'Acme Ltda', cnpj: CNPJ, createdAt, updatedAt },
      id,
    );

    expect(company.id.equals(id)).toBe(true);
    expect(company.createdAt).toBe(createdAt);
    expect(company.updatedAt).toBe(updatedAt);
  });

  it('atualiza o nome e registra a data da alteração', () => {
    const company = Company.create({
      name: 'Acme Ltda',
      cnpj: CNPJ,
    });

    company.rename('Acme Indústria Ltda');

    expect(company.name).toBe('Acme Indústria Ltda');
    expect(company.updatedAt).toBeInstanceOf(Date);
  });

  it('não gera eventos de domínio', () => {
    const company = Company.create({
      name: 'Acme Ltda',
      cnpj: CNPJ,
    });

    company.rename('Outra');

    expect(company.domainEvents).toHaveLength(0);
  });

  it('nasce ativa e sem logo', () => {
    const company = Company.create({ name: ' Acme Ltda ', cnpj: CNPJ });

    expect(company.isActive).toBe(true);
    expect(company.logoKey).toBeNull();
    expect(company.name).toBe('Acme Ltda');
  });

  it('troca a logo e devolve a anterior', () => {
    const company = Company.create({ name: 'Acme Ltda', cnpj: CNPJ });

    expect(company.changeLogo('logo-1.png')).toBeNull();
    expect(company.changeLogo('logo-2.png')).toBe('logo-1.png');
    expect(company.logoKey).toBe('logo-2.png');
  });

  it('desativa e ativa, marcando a alteração só quando muda', () => {
    const company = Company.create({ name: 'Acme Ltda', cnpj: CNPJ });

    company.activate();
    expect(company.updatedAt).toBeNull();

    company.deactivate();
    expect(company.isActive).toBe(false);
    expect(company.updatedAt).toBeInstanceOf(Date);

    company.activate();
    expect(company.isActive).toBe(true);
  });
});
