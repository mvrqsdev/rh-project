import { UniqueEntityID } from '../../../../core/entities/unique-entity-id';
import { Company } from './company';

describe('Company', () => {
  it('cria a empresa com id novo e data de criação', () => {
    const before = new Date();

    const company = Company.create({
      name: 'Acme Ltda',
      cnpj: '12345678000195',
    });

    expect(company.id).toBeInstanceOf(UniqueEntityID);
    expect(company.name).toBe('Acme Ltda');
    expect(company.cnpj).toBe('12345678000195');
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
      { name: 'Acme Ltda', cnpj: '12345678000195', createdAt, updatedAt },
      id,
    );

    expect(company.id.equals(id)).toBe(true);
    expect(company.createdAt).toBe(createdAt);
    expect(company.updatedAt).toBe(updatedAt);
  });

  it('atualiza o nome e registra a data da alteração', () => {
    const company = Company.create({
      name: 'Acme Ltda',
      cnpj: '12345678000195',
    });

    company.rename('Acme Indústria Ltda');

    expect(company.name).toBe('Acme Indústria Ltda');
    expect(company.updatedAt).toBeInstanceOf(Date);
  });

  it('não gera eventos de domínio', () => {
    const company = Company.create({
      name: 'Acme Ltda',
      cnpj: '12345678000195',
    });

    company.rename('Outra');

    expect(company.domainEvents).toHaveLength(0);
  });
});
