# `@rh/contracts`

Contratos da API: o formato do que trafega entre o server e o web. Cada rota tem um **schema Zod** e o **tipo inferido** dele, exportados por este pacote.

- O **web** valida com o schema Zod direto (formulários e respostas da API).
- O **server** valida com **class-validator**. O DTO é uma classe que **`implements`** o tipo do contrato: se um campo mudar aqui, o server para de compilar.
- As regras finas (formato, tamanho) ficam escritas nos dois lados. Cada DTO tem um **teste de paridade** que passa os mesmos casos válidos e inválidos no schema e no DTO e confere que os dois concordam.

## Onde fica cada contrato

Um arquivo por rota (ou grupo pequeno de rotas), em `src/<contexto>/<nome>.contract.ts`, exportado em `src/index.ts`:

```
src/
├── auth/sign-in.contract.ts         POST /auth/login             signInRequestSchema / SignInRequest
├── auth/session.contract.ts         POST /auth/login, /auth/me   sessionResponseSchema / SessionResponse
├── auth/password-reset.contract.ts  POST /auth/forgot-password   forgotPasswordRequestSchema / ForgotPasswordRequest
│                                    POST /auth/reset-password    resetPasswordRequestSchema / ResetPasswordRequest
├── auth/first-access.contract.ts    POST /auth/first-access      firstAccessRequestSchema / FirstAccessRequest
├── companies/company.contract.ts    /companies (só admin)        companyRequestSchema, listCompaniesQuerySchema,
│                                                                 companyResponseSchema, companyListResponseSchema...
├── document-templates/              /global-document-templates   documentTemplateRequestSchema (chave repetida: erro
│   document-template.contract.ts    (só admin) e                 no campo key), listDocumentTemplatesQuerySchema,
│                                    /document-templates (RH)     documentTemplateResponseSchema,
│                                                                 documentTemplateListResponseSchema...
├── health/health.contract.ts        GET /health                  healthResponseSchema / HealthResponse
├── me/active-company.contract.ts    /me/companies,               myCompaniesResponseSchema,
│                                    /me/active-company           switchActiveCompanyRequestSchema,
│                                                                 activeCompanyUnavailableErrorSchema (403 do RH),
│                                                                 activeCompanyChangedErrorSchema (409 do RH)
├── users/user.contract.ts           /users (só admin)            userRequestSchema, listUsersQuerySchema,
│                                                                 userResponseSchema, userListResponseSchema...
└── index.ts                         exporta todos
```

Nomes: `<ação>RequestSchema` / `<Ação>Request` para o corpo da requisição, e `<recurso>ResponseSchema` / `<Recurso>Response` para a resposta.

```ts
// src/companies/create-company.contract.ts
import { z } from 'zod';

export const createCompanyRequestSchema = z.object({
  name: z.string().trim().min(1).max(200),
  cnpj: z.string(),
});

export type CreateCompanyRequest = z.infer<typeof createCompanyRequestSchema>;
```

- **Só dados que vão em JSON:** datas como string ISO (`z.iso.datetime()`), nunca `Date`.
- **Constantes compartilhadas** (ex.: `MAX_PASSWORD_LENGTH`) saem daqui, para o DTO usar o mesmo número.
- **Regras de negócio** (CNPJ já cadastrado, permissão) não ficam no contrato: são do server.

## No server: DTO + teste de paridade

```ts
// packages/server/src/infra/http/dtos/auth/sign-in.dto.ts
export class SignInDto implements SignInRequest {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(1)
  @MaxLength(MAX_PASSWORD_LENGTH)
  password: string;
}
```

```ts
// sign-in.dto.spec.ts, ao lado do DTO
expect(
  await dtoParityMismatches(signInRequestSchema, SignInDto, {
    valid: [{ email: 'maria@empresa.com.br', password: 'x' }],
    invalid: [
      { email: 'maria', password: 'x' },
      { email: 'maria@empresa.com.br', password: '' },
    ],
  }),
).toEqual([]);
```

`dtoParityMismatches` fica em `packages/server/test/contracts/dto-parity.ts`. Ele devolve os casos em que o Zod ou o DTO deu uma resposta diferente da esperada, com as restrições do class-validator que falharam. Os dois descartam campos fora do contrato: o `ValidationPipe` global do server usa `whitelist: true`, sem `forbidNonWhitelisted`, como o Zod faz por padrão.

Inclua nos casos os limites (tamanho mínimo e máximo exatos) e os tipos errados (número no lugar de texto, campo ausente): é onde o Zod e o class-validator mais divergem.

Nas respostas, o presenter do server devolve o tipo do contrato (`HealthPresenter.toHTTP(): HealthResponse`), e o e2e valida o corpo com o schema.

## No web

```ts
import { healthResponseSchema } from '@rh/contracts';

const health = healthResponseSchema.parse(await response.json());
```

Veja `packages/web/src/lib/api/health.ts`.

## Build

O pacote é ESM, compilado com `tsc` para `dist/` (JS + `.d.ts`, fora do git). O server (CommonJS) o carrega por `require(esm)`, e o web normalmente.

| Comando                         | O que faz                                                  |
| ------------------------------- | ---------------------------------------------------------- |
| `npm run build:contracts`       | Compila para `dist/`. O `npm install` já faz isso sozinho. |
| `npm run dev:contracts`         | Recompila a cada alteração (`tsc --watch`).                |
| `npm test -w @rh/contracts`     | Testes dos schemas (Vitest).                               |
| `npm run lint -w @rh/contracts` | ESLint (preset `@rh/eslint-config/base`).                  |

Ao mudar um contrato com o server ou o web rodando em dev, deixe o `npm run dev:contracts` aberto em outro terminal: eles leem o `dist`, não o `src`.
