# rh-admissoes

Monorepo do projeto, organizado com [npm workspaces](https://docs.npmjs.com/cli/using-npm/workspaces).

| Workspace                | Pacote              | O que é                                                    |
| ------------------------ | ------------------- | ---------------------------------------------------------- |
| `packages/server`        | `server`            | API em NestJS.                                             |
| `packages/web`           | `web`               | Frontend em Next.js.                                       |
| `packages/eslint-config` | `@rh/eslint-config` | Presets de ESLint compartilhados pelos apps.               |
| `packages/contracts`     | `@rh/contracts`     | Contratos da API (schemas Zod e tipos) entre server e web. |

## Requisitos

- **Node.js 24.9 ou superior** (o CI usa o Node 24). Os testes do server não rodam em versões menores. Veja o [README do server](packages/server/README.md#testes).
- npm, que já vem com o Node.
- **Docker** com Docker Compose, para os serviços de desenvolvimento (banco, e-mail e storage).

```bash
npm ci
```

O `npm ci` também compila o `@rh/contracts` (script `prepare`), que o server e o web importam.

## Ambiente de desenvolvimento

O `docker-compose.yml` da raiz sobe os serviços que o server usa:

| Serviço    | Para quê                                 | Endereço                                                      |
| ---------- | ---------------------------------------- | ------------------------------------------------------------- |
| PostgreSQL | Banco de dados                           | `localhost:5432` (usuário `rh`, senha `rh`, banco `rh`)       |
| Mailpit    | Captura os e-mails enviados em dev       | SMTP em `localhost:1025`, caixa em http://localhost:8025      |
| SeaweedFS  | Storage compatível com S3 (bucket local) | `http://localhost:8333` (chave `rh`, segredo `rh-secret-dev`) |

As credenciais são só de desenvolvimento. O SeaweedFS substitui o MinIO, que deixou de publicar imagem Docker pública. Ele cria o bucket no primeiro upload, e nenhum arquivo é lido sem credencial ou URL assinada.

Primeira vez:

```bash
npm run services:up                                  # sobe os serviços e espera ficarem prontos
cp packages/server/.env.example packages/server/.env # variáveis do server
npm run db:generate -w server                        # gera o Prisma Client
npm run db:deploy -w server                          # aplica as migrations no banco de dev
npm run db:seed -w server                            # cria o admin (defina SEED_ADMIN_PASSWORD no .env)
npm run dev:server                                   # API em http://localhost:4000
```

Em outro terminal, o web:

```bash
cp packages/web/.env.example packages/web/.env       # endereço do server (API_URL)
npm run dev:web                                      # http://localhost:3000
```

Entre com o `SEED_ADMIN_EMAIL` e a `SEED_ADMIN_PASSWORD` do `.env` do server. Os e-mails (esqueci minha senha, primeiro acesso) chegam no Mailpit.

`npm run services:down` desliga os serviços. Os dados ficam em volumes do Docker e voltam no próximo `services:up`. Para apagar tudo, use `docker compose down -v`.

Banco, migrations e o padrão de repositório estão no [README do server](packages/server/README.md#banco-de-dados-prisma). Os eventos de domínio e o envio de e-mail (outbox) também estão no [README do server](packages/server/README.md#eventos-e-e-mail-outbox), assim como o storage de arquivos (S3/R2) ([armazenamento](packages/server/README.md#armazenamento-de-arquivos-s3)).

## Comandos

Todos rodam a partir da raiz. Os comandos de lint e de teste rodam o script de mesmo nome em cada workspace que o tiver.

| Comando                   | O que faz                                            |
| ------------------------- | ---------------------------------------------------- |
| `npm run dev:server`      | Sobe o server em modo watch.                         |
| `npm run dev:web`         | Sobe o web em modo de desenvolvimento.               |
| `npm run services:up`     | Sobe PostgreSQL, Mailpit e SeaweedFS (Docker).       |
| `npm run services:down`   | Desliga os serviços do Docker.                       |
| `npm run build:contracts` | Compila o `@rh/contracts` para `dist/`.              |
| `npm run dev:contracts`   | Recompila o `@rh/contracts` a cada alteração.        |
| `npm run lint`            | Roda o ESLint em todos os workspaces.                |
| `npm run lint:fix`        | Roda o ESLint e aplica as correções automáticas.     |
| `npm run format`          | Formata o repositório inteiro com o Prettier.        |
| `npm run format:check`    | Verifica a formatação sem alterar nada.              |
| `npm test`                | Roda os testes de todos os workspaces.               |
| `npm run test:e2e`        | Roda os testes e2e (hoje, só o server tem).          |
| `npm run test:cov`        | Roda os testes e gera a cobertura de cada workspace. |

Para rodar um workspace só, use `-w`: `npm test -w server`, `npm test -w web`, `npm test -w @rh/eslint-config`.

## Testes

Cada workspace usa o runner que combina com a sua stack. Como rodar e como escrever testes está no README de cada um:

| Workspace       | Runner                        | Onde ficam os testes                                        | Documentação                                                |
| --------------- | ----------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------- |
| `server`        | Jest + ts-jest                | `src/**/*.spec.ts` (unitários) e `test/*.e2e-spec.ts` (e2e) | [README do server](packages/server/README.md#testes)        |
| `web`           | Vitest + Testing Library      | `*.test.ts(x)` ao lado do arquivo testado                   | [README do web](packages/web/README.md#testes)              |
| `eslint-config` | `node --test` + API do ESLint | `test/presets.test.mjs`, com um fixture por preset          | [README do eslint-config](packages/eslint-config/README.md) |
| `contracts`     | Vitest                        | `src/**/*.test.ts`, ao lado do contrato                     | [README do contracts](packages/contracts/README.md)         |

Quando um workspace falha, os outros continuam rodando, e o comando termina com erro no final. Assim, o log mostra todas as falhas de uma vez.

**Ao criar um workspace novo**, adicione um script `test` no `package.json` dele. Sem esse script, o workspace fica fora do `npm test` da raiz e do CI, e nenhum aviso aparece.

## Contratos da API

O formato de cada requisição e resposta fica no `@rh/contracts`: um schema Zod e o tipo inferido dele. O web valida com o schema. O server usa um DTO class-validator que faz `implements` do tipo, com um teste de paridade entre os dois. Veja o [README do contracts](packages/contracts/README.md).

## CI e regras de merge

O workflow `.github/workflows/ci.yml` roda em todo Pull Request e em todo push na `main`, com dois jobs:

- **Lint:** gera o Prisma Client e compila o `@rh/contracts`, depois `npm run format:check` e `npm run lint`.
- **Test:** gera o Prisma Client, compila o `@rh/contracts`, sobe o Mailpit e o SeaweedFS do docker-compose, aplica as migrations do outbox pelo CLI (`outbox:migrate` e `outbox:status`, como no deploy), depois roda `npm test` e `npm run test:e2e`, com um PostgreSQL como serviço do job.

O ruleset da `main` só libera o merge quando:

- os checks `Lint` e `Test` passam;
- a PR tem pelo menos 1 aprovação (um push novo descarta as aprovações anteriores).

O merge é sempre por squash.

## Contribuindo

- As mensagens de commit seguem o [Conventional Commits](https://www.conventionalcommits.org/pt-br), validado pelo commitlint no hook do husky. Exemplo: `feat(server): adiciona módulo de candidatos`. Escopos sugeridos: `server`, `web`, `mobile`, `contracts`, `eslint-config`, `deps`, `ci`, `repo`.
- Toda PR usa o template em `.github/pull_request_template.md` e referencia a issue que resolve (`Closes #N`).
- Toda PR que muda comportamento vem com testes.
