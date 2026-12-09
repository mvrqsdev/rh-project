import { describe, expect, it } from 'vitest';
import {
  companyListResponseSchema,
  companyRequestSchema,
  listCompaniesQuerySchema,
  MAX_COMPANIES_PER_PAGE,
  MAX_COMPANY_NAME_LENGTH,
} from './company.contract.js';

describe('companyRequestSchema', () => {
  it.each([
    ['CNPJ com máscara', { name: 'Acme', cnpj: '12.345.678/0001-95' }],
    ['CNPJ sem máscara', { name: 'Acme', cnpj: '12345678000195' }],
    ['CNPJ alfanumérico', { name: 'Acme', cnpj: '12.ABC.345/01DE-35' }],
    [
      'nome no limite',
      { name: 'x'.repeat(MAX_COMPANY_NAME_LENGTH), cnpj: '1' },
    ],
  ])('aceita %s', (_, body) => {
    expect(companyRequestSchema.safeParse(body).success).toBe(true);
  });

  it.each([
    ['nome vazio', { name: '', cnpj: '12345678000195' }],
    ['nome só com espaços', { name: '   ', cnpj: '12345678000195' }],
    [
      'nome longo demais',
      { name: 'x'.repeat(MAX_COMPANY_NAME_LENGTH + 1), cnpj: '12345678000195' },
    ],
    ['sem CNPJ', { name: 'Acme' }],
    ['CNPJ vazio', { name: 'Acme', cnpj: '' }],
    ['CNPJ longo demais', { name: 'Acme', cnpj: '1'.repeat(19) }],
  ])('recusa %s', (_, body) => {
    expect(companyRequestSchema.safeParse(body).success).toBe(false);
  });
});

describe('listCompaniesQuerySchema', () => {
  it('converte os números da query string', () => {
    expect(
      listCompaniesQuerySchema.parse({
        page: '2',
        perPage: '50',
        status: 'active',
      }),
    ).toEqual({ page: 2, perPage: 50, status: 'active' });
  });

  it.each([
    [{ page: '0' }],
    [{ page: '1.5' }],
    [{ page: 'abc' }],
    [{ perPage: String(MAX_COMPANIES_PER_PAGE + 1) }],
    [{ status: 'todas' }],
  ])('recusa %j', (query) => {
    expect(listCompaniesQuerySchema.safeParse(query).success).toBe(false);
  });
});

describe('companyListResponseSchema', () => {
  it('aceita uma página com uma empresa sem logo', () => {
    expect(
      companyListResponseSchema.safeParse({
        companies: [
          {
            id: '0b6a3f2e-9c1d-4e5f-8a7b-6c5d4e3f2a1b',
            name: 'Acme',
            cnpj: '12345678000195',
            logoUrl: null,
            isActive: true,
            createdAt: '2026-12-09T12:00:00.000Z',
            updatedAt: null,
          },
        ],
        total: 1,
        page: 1,
        perPage: 20,
      }).success,
    ).toBe(true);
  });
});
