import { UniqueEntityID } from '../../../../core/entities/unique-entity-id';
import { Company } from '../../../../domain/companies/enterprise/entities/company';
import { Cnpj } from '../../../../domain/companies/enterprise/entities/value-objects/cnpj';
import type { Company as PrismaCompany } from '../generated/client';
import { PrismaCompanyMapper } from './prisma-company-mapper';

describe('PrismaCompanyMapper', () => {
  const raw: PrismaCompany = {
    id: '0b8f1c1e-1d1a-4c55-9f53-7e5b8f2f3c10',
    name: 'Acme Ltda',
    cnpj: '11222333000181',
    logoKey: 'companies/0b8f1c1e-1d1a-4c55-9f53-7e5b8f2f3c10/logo-1.png',
    isActive: false,
    createdAt: new Date('2026-01-01T10:00:00.000Z'),
    updatedAt: null,
  };

  it('converte a linha do banco na entidade de domínio', () => {
    const company = PrismaCompanyMapper.toDomain(raw);

    expect(company).toBeInstanceOf(Company);
    expect(company.id.toString()).toBe(raw.id);
    expect(company.name).toBe(raw.name);
    expect(company.cnpj.value).toBe(raw.cnpj);
    expect(company.logoKey).toBe(raw.logoKey);
    expect(company.isActive).toBe(false);
    expect(company.createdAt).toEqual(raw.createdAt);
    expect(company.updatedAt).toBeNull();
  });

  it('converte a entidade de domínio nos dados do Prisma', () => {
    const company = Company.create(
      {
        name: 'Acme Ltda',
        cnpj: Cnpj.fromTrusted(raw.cnpj),
        logoKey: raw.logoKey,
        isActive: raw.isActive,
        createdAt: raw.createdAt,
        updatedAt: new Date('2026-02-01T10:00:00.000Z'),
      },
      new UniqueEntityID(raw.id),
    );

    expect(PrismaCompanyMapper.toPrisma(company)).toEqual({
      ...raw,
      updatedAt: new Date('2026-02-01T10:00:00.000Z'),
    });
  });

  it('ida e volta preserva os dados', () => {
    const company = PrismaCompanyMapper.toDomain(raw);

    expect(PrismaCompanyMapper.toPrisma(company)).toEqual(raw);
  });
});
