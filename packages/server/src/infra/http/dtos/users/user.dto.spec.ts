import {
  changeUserStatusRequestSchema,
  listUsersQuerySchema,
  MAX_EMAIL_LENGTH,
  MAX_USER_COMPANIES,
  MAX_USER_NAME_LENGTH,
  MAX_USERS_PAGE,
  MAX_USERS_PER_PAGE,
  userRequestSchema,
} from '@rh/contracts';
import { dtoParityMismatches } from '../../../../../test/contracts/dto-parity';
import { ChangeUserStatusDto } from './change-user-status.dto';
import { ListUsersQueryDto } from './list-users-query.dto';
import { UserDto } from './user.dto';

const COMPANY = '7d444840-9dc0-41e6-8a5c-1b5a6c4a6c2e';
const BODY = {
  name: 'Maria',
  email: 'maria@empresa.com.br',
  isAdmin: false,
  companyIds: [COMPANY],
};

describe('UserDto', () => {
  it('concorda com o contrato userRequestSchema', async () => {
    const mismatches = await dtoParityMismatches(userRequestSchema, UserDto, {
      valid: [
        BODY,
        { ...BODY, isAdmin: true, companyIds: [] },
        { ...BODY, name: ' Maria ' },
        { ...BODY, name: 'x'.repeat(MAX_USER_NAME_LENGTH) },
        { ...BODY, companyIds: [COMPANY.toUpperCase()] },
        { ...BODY, companyIds: Array(MAX_USER_COMPANIES).fill(COMPANY) },
        { ...BODY, extra: true },
        {
          ...BODY,
          email: `${'a'.repeat(MAX_EMAIL_LENGTH - '@empresa.com'.length)}@empresa.com`,
        },
      ],
      invalid: [
        {},
        { ...BODY, name: '' },
        { ...BODY, name: '   ' },
        { ...BODY, name: 'x'.repeat(MAX_USER_NAME_LENGTH + 1) },
        { ...BODY, name: 42 },
        { ...BODY, email: 'maria' },
        // Acima do limite, o índice único do e-mail recusaria (500).
        {
          ...BODY,
          email: `${'a'.repeat(MAX_EMAIL_LENGTH)}@empresa.com`,
        },
        // O `@IsEmail()` aceitaria; o `z.email()`, não.
        { ...BODY, email: 'joão@empresa.com.br' },
        { ...BODY, email: undefined },
        { ...BODY, isAdmin: 'false' },
        { ...BODY, isAdmin: undefined },
        { ...BODY, companyIds: undefined },
        { ...BODY, companyIds: COMPANY },
        { ...BODY, companyIds: ['1'] },
        { ...BODY, companyIds: [42] },
        // Versão 0 e variante errada: o `z.uuid()` recusa.
        { ...BODY, companyIds: ['7d444840-9dc0-01e6-8a5c-1b5a6c4a6c2e'] },
        { ...BODY, companyIds: ['7d444840-9dc0-41e6-0a5c-1b5a6c4a6c2e'] },
        { ...BODY, companyIds: Array(MAX_USER_COMPANIES + 1).fill(COMPANY) },
      ],
    });

    expect(mismatches).toEqual([]);
  });
});

describe('ChangeUserStatusDto', () => {
  it('concorda com o contrato changeUserStatusRequestSchema', async () => {
    const mismatches = await dtoParityMismatches(
      changeUserStatusRequestSchema,
      ChangeUserStatusDto,
      {
        valid: [{ isActive: true }, { isActive: false }],
        invalid: [
          {},
          { isActive: 'true' },
          { isActive: 1 },
          { isActive: null },
        ],
      },
    );

    expect(mismatches).toEqual([]);
  });
});

describe('ListUsersQueryDto', () => {
  it('concorda com o contrato listUsersQuerySchema', async () => {
    const mismatches = await dtoParityMismatches(
      listUsersQuerySchema,
      ListUsersQueryDto,
      {
        // Como chega da query string: tudo texto.
        valid: [
          {},
          { page: '1', perPage: '20' },
          {
            page: String(MAX_USERS_PAGE),
            perPage: String(MAX_USERS_PER_PAGE),
          },
          { search: 'maria', status: 'pending' },
          { status: 'active' },
          { status: 'inactive' },
          { search: '' },
          { companyId: COMPANY },
        ],
        invalid: [
          { page: '0' },
          { page: '1.5' },
          { page: 'abc' },
          { page: String(MAX_USERS_PAGE + 1) },
          { perPage: String(MAX_USERS_PER_PAGE + 1) },
          { search: 'x'.repeat(MAX_USER_NAME_LENGTH + 1) },
          { status: 'PENDING_FIRST_ACCESS' },
          { status: 'todos' },
          { companyId: 'x' },
          { companyId: '' },
          // Chave repetida na query string vira array: o DTO recusa e o
          // `z.coerce` aceita `['1']`. Fica de fora da paridade (o server é
          // o mais estrito).
        ],
      },
    );

    expect(mismatches).toEqual([]);
  });
});
