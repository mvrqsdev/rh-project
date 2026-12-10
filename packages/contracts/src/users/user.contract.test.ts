import { describe, expect, it } from 'vitest';
import {
  listUsersQuerySchema,
  MAX_USER_COMPANIES,
  MAX_USER_NAME_LENGTH,
  MAX_USERS_PER_PAGE,
  userListResponseSchema,
  userRequestSchema,
} from './user.contract.js';

const COMPANY = '7d444840-9dc0-41e6-8a5c-1b5a6c4a6c2e';

describe('userRequestSchema', () => {
  const body = {
    name: 'Maria',
    email: 'maria@empresa.com.br',
    isAdmin: false,
    companyIds: [COMPANY],
  };

  it.each([
    ['o corpo completo', body],
    ['sem empresas', { ...body, companyIds: [] }],
    ['nome no limite', { ...body, name: 'x'.repeat(MAX_USER_NAME_LENGTH) }],
  ])('aceita %s', (_, value) => {
    expect(userRequestSchema.safeParse(value).success).toBe(true);
  });

  it.each([
    ['nome só com espaços', { ...body, name: '   ' }],
    [
      'nome longo demais',
      { ...body, name: 'x'.repeat(MAX_USER_NAME_LENGTH + 1) },
    ],
    ['e-mail inválido', { ...body, email: 'maria' }],
    ['isAdmin como texto', { ...body, isAdmin: 'false' }],
    ['empresa que não é UUID', { ...body, companyIds: ['1'] }],
    [
      'empresas demais',
      { ...body, companyIds: Array(MAX_USER_COMPANIES + 1).fill(COMPANY) },
    ],
    ['sem companyIds', { name: 'Maria', email: body.email, isAdmin: false }],
  ])('recusa %s', (_, value) => {
    expect(userRequestSchema.safeParse(value).success).toBe(false);
  });
});

describe('listUsersQuerySchema', () => {
  it('converte os números da query string', () => {
    expect(
      listUsersQuerySchema.parse({
        page: '2',
        perPage: '10',
        status: 'pending',
        companyId: COMPANY,
      }),
    ).toEqual({ page: 2, perPage: 10, status: 'pending', companyId: COMPANY });
  });

  it.each([
    { perPage: String(MAX_USERS_PER_PAGE + 1) },
    { status: 'PENDING_FIRST_ACCESS' },
    { companyId: 'x' },
  ])('recusa %o', (query) => {
    expect(listUsersQuerySchema.safeParse(query).success).toBe(false);
  });
});

describe('userListResponseSchema', () => {
  it('aceita a listagem que o server devolve', () => {
    expect(
      userListResponseSchema.safeParse({
        users: [
          {
            id: COMPANY,
            name: 'Maria',
            email: 'maria@empresa.com.br',
            isAdmin: false,
            status: 'active',
            companies: [{ id: COMPANY, name: 'Acme', isActive: false }],
            createdAt: '2026-12-10T12:00:00.000Z',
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
