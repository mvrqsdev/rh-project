import { describe, expect, it } from 'vitest';
import {
  ACTIVE_COMPANY_CHANGED,
  ACTIVE_COMPANY_UNAVAILABLE,
  activeCompanyChangedErrorSchema,
  activeCompanyUnavailableErrorSchema,
  myCompaniesResponseSchema,
  switchActiveCompanyRequestSchema,
} from './active-company.contract.js';

const id = '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d';

describe('myCompaniesResponseSchema', () => {
  it('aceita a lista com a empresa ativa', () => {
    expect(
      myCompaniesResponseSchema.safeParse({
        companies: [{ id, name: 'Mérya', logoUrl: 'https://s3.test/l.png' }],
        activeCompanyId: id,
      }).success,
    ).toBe(true);
  });

  it('aceita a lista vazia, sem empresa ativa', () => {
    expect(
      myCompaniesResponseSchema.safeParse({
        companies: [],
        activeCompanyId: null,
      }).success,
    ).toBe(true);
  });
});

describe('switchActiveCompanyRequestSchema', () => {
  it('pede o id da empresa', () => {
    expect(
      switchActiveCompanyRequestSchema.safeParse({ companyId: id }).success,
    ).toBe(true);
    expect(
      switchActiveCompanyRequestSchema.safeParse({ companyId: 'abc' }).success,
    ).toBe(false);
    expect(switchActiveCompanyRequestSchema.safeParse({}).success).toBe(false);
  });
});

describe('activeCompanyChangedErrorSchema', () => {
  it('reconhece o 409 da empresa trocada em outra aba', () => {
    expect(
      activeCompanyChangedErrorSchema.safeParse({
        statusCode: 409,
        code: ACTIVE_COMPANY_CHANGED,
        message: 'A empresa ativa mudou.',
      }).success,
    ).toBe(true);
    expect(
      activeCompanyChangedErrorSchema.safeParse({
        statusCode: 409,
        message: 'O registro foi alterado por outra operação.',
      }).success,
    ).toBe(false);
  });
});

describe('activeCompanyUnavailableErrorSchema', () => {
  it('reconhece o 403 da empresa ativa indisponível', () => {
    expect(
      activeCompanyUnavailableErrorSchema.safeParse({
        statusCode: 403,
        code: ACTIVE_COMPANY_UNAVAILABLE,
        message: 'A empresa selecionada foi desativada.',
        error: 'Forbidden',
      }).success,
    ).toBe(true);
    expect(
      activeCompanyUnavailableErrorSchema.safeParse({
        statusCode: 403,
        message: 'Apenas administradores.',
      }).success,
    ).toBe(false);
  });
});
