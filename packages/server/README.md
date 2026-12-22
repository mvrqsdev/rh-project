<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Arquitetura (DDD)

### Estrutura de pastas

```
src/
├── core/                     blocos genéricos, sem Nest e sem banco
│   ├── entities/             UniqueEntityID, Entity, ValueObject, AggregateRoot, WatchedList
│   ├── events/               DomainEvent, EventHandler
│   ├── errors/               DomainError e erros base (ResourceNotFoundError, NotAllowedError)
│   ├── types/                Optional<T, K>, JsonValue / JsonObject
│   └── either.ts             Either (left = falha, right = sucesso)
├── domain/<contexto>/
│   ├── enterprise/           entidades, agregados, value objects e eventos do contexto
│   └── application/          services (casos de uso), interfaces de repositório e handlers de eventos
├── domain/shared/application/ contratos usados por mais de um contexto (ex.: EmailSender, FileStorage)
└── infra/                    Nest: http, banco, auth, outbox (events/), e-mail (mail/), storage, env, seed
test/
├── cryptography/             FakePasswordHasher (hash previsível nos testes unitários)
├── email/                    InMemoryEmailSender (e-mails enviados pelos handlers)
├── events/                   InMemoryOutbox (substituto do outbox nos testes unitários)
├── repositories/             repositórios in-memory usados nos testes unitários dos services
└── storage/                  InMemoryFileStorage (substituto do storage nos testes unitários)
```

`core` e `domain` não importam nada de `infra`, do Nest nem do Prisma. A dependência é sempre de fora para dentro: `infra` → `application` → `enterprise` → `core`.

### Blocos do `core`

| Bloco                       | Para que serve                                                                                                                                                                                                                         |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `UniqueEntityID`            | Id das entidades (UUID gerado quando não é informado).                                                                                                                                                                                 |
| `Entity<Props>`             | Entidade com identidade: igualdade pelo id. A subclasse expõe um `static create(...)`; o construtor é protegido.                                                                                                                       |
| `ValueObject<Props>`        | Objeto sem identidade (ex.: CPF, endereço): igualdade por todas as propriedades.                                                                                                                                                       |
| `AggregateRoot<Props>`      | Entidade raiz de um agregado. Gera eventos com `addDomainEvent` e os guarda até o repositório gravá-los no outbox.                                                                                                                     |
| `WatchedList<T>`            | Lista filha do agregado que rastreia itens novos (`getNewItems`), removidos (`getRemovedItems`) e, com `hasChanged`, alterados (`getUpdatedItems`), para o repositório gravar só a diferença. `commit()` zera a diferença após o save. |
| `DomainEvent`               | Evento serializável: `{ topic, payload }`, com payload só de JSON (ids, strings, números; datas como string ISO). É o que vai para o outbox.                                                                                           |
| `EventHandler<Event>`       | Reação a um evento (`handle(event)`), no `application`. A infra liga o handler ao outbox como consumidor.                                                                                                                              |
| `Either` / `left` / `right` | Retorno dos services: erro de domínio no `left`, sucesso no `right`, sem lançar exceção.                                                                                                                                               |
| `DomainError`               | Base dos erros de domínio. `ResourceNotFoundError` e `NotAllowedError` já existem.                                                                                                                                                     |

### Convenções

- **Service ≠ HTTP.** O service recebe e devolve dados do domínio, nunca DTO HTTP. O controller converte a entrada (DTO, validado pelos contratos de `@rh/contracts`) e a saída (presenter), e transforma cada `DomainError` do `left` no status HTTP certo.
- **Repositórios.** Cada repositório é uma classe abstrata no `application` do contexto (o Nest injeta pela classe). A implementação real fica na infra, e uma implementação in-memory fica em `test/repositories/`, usada nos testes unitários dos services, que rodam sem banco.
- **Listas filhas.** Use `WatchedList` para coleções do agregado. No save, o repositório insere `getNewItems()`, apaga `getRemovedItems()` e, depois de gravar, chama `commit()` na lista, para um segundo save não repetir a diferença. Para itens que também mudam, faça os itens imutáveis, troque a lista com `update()` e implemente `hasChanged` na subclasse: os alterados saem em `getUpdatedItems()` (veja `DocumentTemplateItemList`).
- **Eventos de domínio.** Os eventos **não** são despachados em memória. O agregado chama `addDomainEvent({ topic, payload })`, e o evento fica guardado nele. O repositório real grava o agregado e os eventos no outbox (`@nestjs/outbox`) na mesma transação (`prisma.$transaction(async (tx) => ...)`, com o id do agregado como `key`), e depois do commit tira do agregado os eventos gravados (`aggregate.clearEvents(gravados)`; sem argumento, `clearEvents()` tira todos). Se a transação falhar, nada vai para o outbox e os eventos continuam no agregado. O relay do outbox entrega as mensagens em segundo plano, com retry (ver #13 e #14).
- **Handlers.** Ficam no `application`, implementam `EventHandler<Evento>` e não conhecem o outbox. A infra os liga como consumidores (`@OnOutboxMessage(topic, { consumer })`) e chama `handle({ topic, payload })`. A entrega é "pelo menos uma vez", então o handler precisa tolerar receber o mesmo evento de novo.
- **Testes.** O repositório in-memory recebe um `InMemoryOutbox` (`test/events/`), chama `outbox.add(aggregate)` e depois `aggregate.clearEvents()` no save. O teste confere `outbox.messages` e executa o handler com `outbox.deliver(topic, handler)`. O fluxo completo (agregado → save → evento gravado → handler executado) está em `src/core/events/domain-event.spec.ts`.

## Banco de dados (Prisma)

PostgreSQL com [Prisma 7](https://www.prisma.io/docs/orm), pelo driver adapter `@prisma/adapter-pg`. Para subir o banco de dev, veja o [README da raiz](../../README.md#ambiente-de-desenvolvimento).

| Arquivo                                       | O que é                                                                                      |
| --------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `prisma/schema.prisma`                        | Modelos do banco                                                                             |
| `prisma/migrations/`                          | Migrations (commitadas)                                                                      |
| `prisma7.config.ts`                           | Configuração do CLI. O Prisma 7 não lê o `.env` sozinho: o `dotenv` carrega o `DATABASE_URL` |
| `src/infra/database/prisma/generated/`        | Prisma Client gerado. Fica fora do git, do ESLint e do Prettier                              |
| `src/infra/database/prisma/prisma.service.ts` | Cliente do Prisma injetável. O `?schema=` do `DATABASE_URL` escolhe o schema                 |

| Comando                                         | O que faz                                                         |
| ----------------------------------------------- | ----------------------------------------------------------------- |
| `npm run db:generate -w server`                 | Gera o Prisma Client. Rode depois de `npm ci` e de mudar o schema |
| `npm run db:migrate -w server -- --name <nome>` | Cria uma migration a partir do schema e aplica no banco de dev    |
| `npm run db:deploy -w server`                   | Aplica as migrations pendentes (produção e e2e)                   |
| `npm run db:studio -w server`                   | Abre o Prisma Studio                                              |

A versão é a **7.x**: a tag `latest` do CLI `prisma` aponta para a 8 (release candidate), que muda o formato das migrations e não tem `generate`. Não suba para a 8 sem planejar a migração.

### Repositórios com Prisma

O exemplo completo é o agregado `Company` (empresa):

| Camada    | Arquivo                                                                 |
| --------- | ----------------------------------------------------------------------- |
| Contrato  | `src/domain/companies/application/repositories/companies-repository.ts` |
| Prisma    | `src/infra/database/prisma/repositories/prisma-companies-repository.ts` |
| Mapper    | `src/infra/database/prisma/mappers/prisma-company-mapper.ts`            |
| In-memory | `test/repositories/in-memory-companies-repository.ts`                   |
| Teste e2e | `test/infra/database/prisma-companies-repository.e2e-spec.ts`           |

- **O Prisma não vaza para o domínio.** Só a infra importa o client gerado. O mapper converte a linha do banco em entidade (`toDomain`) e a entidade nos dados do Prisma (`toPrisma`).
- **Gravar um agregado passa pelo `AggregateTransaction`** (`src/infra/database/prisma/aggregate-transaction.ts`). Ele abre uma transação interativa (`prisma.$transaction(async (tx) => ...)`), executa a escrita do repositório e grava no outbox os eventos de domínio do agregado, com o id do agregado como `key`. Depois do commit, tira do agregado os eventos que gravou (`aggregate.clearEvents(gravados)`) e acorda o relay (`outbox.notify()`). Um evento gerado enquanto o save estava em andamento fica no agregado para o próximo save. Se qualquer escrita falhar, nada é gravado e os eventos continuam no agregado.

  ```ts
  async create(company: Company): Promise<void> {
    await this.aggregateTransaction.run(company, (tx) =>
      tx.company.create({ data: PrismaCompanyMapper.toPrisma(company) }),
    );
  }
  ```

  Para listas filhas (`WatchedList`), a escrita insere `getNewItems()` e apaga `getRemovedItems()` com o mesmo `tx`. Depois do `run`, chame `commit()` na lista.

- **Registro no `DatabaseModule`:** a implementação Prisma é o provider, e a classe abstrata aponta para ela com `useExisting`. Com `useClass`, a regra `injectable-should-be-provided` do ESLint não enxerga a implementação.

  ```ts
  PrismaCompaniesRepository,
  { provide: CompaniesRepository, useExisting: PrismaCompaniesRepository },
  ```

- **Outbox:** o store PostgreSQL do `@nestjs/outbox` usa o mesmo cliente do Prisma (`fromPrisma`) e guarda as mensagens no schema `nest_outbox`. Fora de produção, ele cria e atualiza esse schema ao subir. A entrega (relay, consumidores, retry e dead letters) está em [Eventos e e-mail](#eventos-e-e-mail-outbox).

## Eventos e e-mail (outbox)

Os eventos de domínio saem do banco pelo relay do [`@nestjs/outbox`][nestjs-outbox], e os e-mails são enviados com o [`@nestjs/mail`][nestjs-mail]. Não há Redis nem fila externa: o PostgreSQL já guarda as mensagens, o retry e as falhas.

[nestjs-outbox]: https://docs.nestjs.com/reliability/outbox
[nestjs-mail]: https://docs.nestjs.com/application/mail

### Do evento ao e-mail

1. O agregado gera o evento (`addDomainEvent`), e o repositório grava o agregado e o evento na mesma transação (`AggregateTransaction`). Se a transação der rollback, o evento não existe, e nenhum e-mail sai.
2. Depois do commit, o repositório acorda o relay (`outbox.notify()`). Sem isso, o relay pega a mensagem na próxima busca, a cada 1s.
3. O relay entrega a mensagem ao consumidor do tópico (`@OnOutboxMessage`), na infra.
4. O consumidor chama o handler do `application` com `deliverToHandler`.
5. O handler envia o e-mail pelo `EmailSender`, sem saber do outbox nem do provedor.

| Peça                            | Arquivo                                                                 |
| ------------------------------- | ----------------------------------------------------------------------- |
| Contrato do envio               | `src/domain/shared/application/email/email-sender.ts`                   |
| Catálogo dos e-mails            | `src/domain/shared/application/email/emails.ts`                         |
| Envio com `@nestjs/mail`        | `src/infra/mail/mailer-email-sender.ts`                                 |
| Módulo do e-mail                | `src/infra/mail/email.module.ts` (importe para injetar o `EmailSender`) |
| Templates                       | `src/infra/mail/templates/` (`layout.pt-BR.html` envolve todos)         |
| Classe e exemplo de cada e-mail | `src/infra/mail/mails/` e `src/infra/mail/mails.ts`                     |
| Pré-visualização (só em dev)    | `src/infra/mail/preview/`: http://localhost:4000/dev/mail               |
| Configuração do outbox          | `src/infra/events/outbox-options.ts` (relay e retry)                    |
| Consumidor → handler            | `src/infra/events/outbox-delivery.ts` (`deliverToHandler`)              |
| Limpeza do inbox                | `src/infra/events/outbox-retention.ts` (todo dia às 3h)                 |
| Teste e2e do fluxo inteiro      | `test/infra/mail/email-outbox.e2e-spec.ts`                              |

### Ligar um handler ao outbox

O handler fica no `application` do contexto e implementa `EventHandler<Evento>`. Na infra, um consumidor o liga ao tópico:

```ts
@Injectable()
export class OnDocumentRejected {
  constructor(private readonly handler: SendDocumentRejectedEmail) {}

  @OnOutboxMessage(DOCUMENT_REJECTED, {
    consumer: 'documents.send-document-rejected-email',
  })
  handle(
    payload: DocumentRejectedEvent['payload'],
    context: OutboxHandlerContext,
  ) {
    return deliverToHandler(this.handler, payload, context);
  }
}
```

- Registre o consumidor como provider no módulo do contexto. O módulo precisa importar o `EmailModule` para o handler receber o `EmailSender`.
- O `consumer` identifica o handler no inbox: **não mude o nome** depois de publicado. Com um nome novo, as mensagens antigas parecem novas e são entregues de novo.
- Um tópico pode ter vários consumidores. Se um falhar, a mensagem volta, e os que já tiveram sucesso não rodam de novo.

### Criar um e-mail

1. Declare o tipo em `emails.ts` (`template` e `data`) e inclua na união `Email`.
2. Crie o template `src/infra/mail/templates/<template>.pt-BR.html`. Ele vai dentro do layout. Sintaxe: `{{ valor }}` (com escape de HTML), `{{#if}}`, `{{#each}}`, e partials em `templates/partials/`. Valores fora de aspas dentro de uma tag são recusados. O texto puro é gerado a partir do HTML.
3. Crie a classe em `src/infra/mail/mails/<template>.mail.ts`, com o assunto e o contexto do template, e registre como provider no `EmailModule`.
4. Adicione o e-mail em `MAILS` (`mails.ts`), com dados de exemplo. Sem isso, o código não compila.
5. Confira em http://localhost:4000/dev/mail/<template> e envie em dev: o Mailpit mostra o e-mail em http://localhost:8025.

Prepare os dados antes: datas e valores já formatados, como texto. O template não chama funções.

### Retry, dead letters e reentrega

- **Retry:** 12 tentativas, com espera de 10s que dobra até 10 min (com variação aleatória), o que cobre cerca de 1h de SMTP fora do ar. Uma entrega que passa de 30s conta como falha, e o envio é abortado.
- **Dead letter:** a mensagem vai para `nest_outbox.dead_letters` quando esgota as tentativas (`exhausted`), ou na hora, num erro permanente do provedor, como endereço recusado ou template quebrado (`rejected`). Um tópico sem consumidor (ex.: no meio de um deploy) é tentado de novo, não recusado.
- **Investigar e reprocessar:** injete o `OutboxDeadLetters`. Ainda não há tela nem rota. Se virar rota, restrinja a administradores, porque a dead letter guarda o payload inteiro.

  ```ts
  await deadLetters.list({ topic: 'documents.document-rejected' }); // mais recentes primeiro
  await deadLetters.requeue(id); // volta para o outbox com as tentativas zeradas e o mesmo id
  await deadLetters.purge(id); // apaga de vez
  ```

- **Reentrega:** a entrega é "pelo menos uma vez". O inbox de cada consumidor pula a mensagem que já processou, inclusive depois de um `requeue`. Se o processo cair entre o envio e o registro no inbox, o e-mail sai de novo, mas com o mesmo `Message-ID` (derivado do id da mensagem), e o cliente de e-mail descarta a cópia. Provedores que trocam o `Message-ID` (como o SES) podem entregar a cópia.
- **Limpeza:** o outbox não apaga nada sozinho. O inbox é limpo todo dia às 3h (registros com mais de 30 dias). As dead letters ficam até alguém fazer `requeue` ou `purge`. Uma dead letter reprocessada depois de 30 dias pode reenviar e-mails que já tinham saído.

### Configuração

| Variável       | Para quê                                                                                                                                            |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SMTP_URL`     | SMTP de saída. Em dev, o Mailpit (`smtp://localhost:1025`). Em produção, o SMTP do provedor (SES, Resend, Postmark...), com usuário e senha na URL. |
| `MAIL_FROM`    | Remetente padrão: `RH <nao-responda@empresa.com.br>`. O domínio precisa de SPF, DKIM e DMARC configurados no provedor.                              |
| `OUTBOX_RELAY` | `on` (padrão) roda o relay neste processo. `off` só em instâncias que atendem a API enquanto outra roda o relay.                                    |

Trocar de provedor é só trocar o `SMTP_URL`. Fora do `localhost`, o STARTTLS é obrigatório (`smtp://`, porta 587), ou use `smtps://` (porta 465).

Se o seu `.env` é anterior ao e-mail, copie para ele as variáveis `SMTP_URL`, `MAIL_FROM` e `OUTBOX_RELAY` do `.env.example`. Sem `SMTP_URL` e `MAIL_FROM`, o server não sobe.

### Produção

- **Migrations do outbox no deploy.** Com `NODE_ENV=production`, o server não cria o schema `nest_outbox`. No deploy, antes de subir a versão nova, rode `npm run db:deploy -w server` e `npm run outbox:migrate -w server`. O `npm run outbox:status -w server` sai com erro enquanto houver migration pendente. O CI roda os dois no job `Test`. O CLI do outbox lê o `DATABASE_URL` do ambiente, não do `.env`.
- **Desligamento:** o `main.ts` chama `app.enableShutdownHooks()`. No `SIGTERM`, o relay termina as entregas em andamento e libera as mensagens que ainda não começou, para outra instância assumir na hora. O Prisma e o pool do SMTP só fecham depois disso (`onApplicationShutdown`).
- **Templates:** o `nest build` copia `src/infra/mail/templates/` para o `dist` (`assets` no `nest-cli.json`). Em produção, os templates ficam em cache.
- **Pré-visualização:** a rota `/dev/mail` não existe com `NODE_ENV=production`.

## Autenticação

Feita com o [`@nestjs/authentication`][nestjs-authentication], com sessão no servidor: o navegador guarda só um token opaco no cookie `__Host-sid` (httpOnly, Secure, SameSite=Lax), e o banco guarda o SHA-256 dele. A decisão e a comparação com JWT em cookie estão na #17.

[nestjs-authentication]: https://docs.nestjs.com/security/authentication

- **Toda rota exige sessão.** O guard do pacote é global. Para liberar uma rota, use `@Public()` (ex.: `/health`). Para restringir a administradores, use `@AdminOnly()` (`src/infra/auth/admin.guard.ts`): quem não é admin recebe 403.
- **O usuário logado** chega com `@CurrentUser()`, já como o `User` do domínio. Ele é lido do banco a cada request, então um usuário inativado perde o acesso na hora. Só o status `ACTIVE` entra (veja [Usuários](#usuários)).
- **Sessão:** dura no máximo 7 dias e cai depois de 1 dia sem uso. Logout, reset de senha e "sair de todos os dispositivos" apagam a sessão no banco, e o efeito é imediato.
- **Senha:** hash scrypt com os parâmetros da OWASP (`PasswordHasher` do pacote). Um hash de parâmetros antigos é trocado no próximo login.
- **CSRF e CORS** (`src/infra/configure-app.ts`): só o web (`WEB_URL`) tem CORS com cookies, e POST, PUT, PATCH e DELETE de outra origem são recusados.

| Peça                                 | Arquivo                                                                      |
| ------------------------------------ | ---------------------------------------------------------------------------- |
| Usuário                              | `src/domain/users/enterprise/entities/user.ts`                               |
| Login (confere e-mail e senha)       | `src/domain/users/application/services/authenticate-user.service.ts`         |
| Seed do admin                        | `src/domain/users/application/services/create-initial-admin.service.ts`      |
| E-mail de reset                      | `src/domain/users/application/handlers/send-password-reset-email.handler.ts` |
| E-mail de primeiro acesso            | `src/domain/users/application/handlers/send-first-access-email.handler.ts`   |
| Configuração do pacote               | `src/infra/auth/authentication-options.ts`                                   |
| Sessões e links no PostgreSQL        | `src/infra/auth/prisma-authentication.store.ts`                              |
| Sessão do cookie → usuário           | `src/infra/auth/session-auth.ts`                                             |
| Reset: achar conta, link, nova senha | `src/infra/auth/outbox-password-reset.handler.ts`                            |
| Rotas de /auth                       | `src/infra/http/controllers/auth/auth.controller.ts`                         |
| Teste e2e                            | `test/infra/auth/authentication.e2e-spec.ts`                                 |

### Esqueci minha senha

1. `POST /auth/forgot-password` chama `PasswordResetService.request(email)`, que responde na hora, igual para qualquer e-mail, e trabalha em segundo plano: o tempo de resposta não revela quem tem conta.
2. Para um usuário ativo, o pacote grava o link (SHA-256 do token, válido por 1h, uso único) e o `OutboxPasswordResetHandler` grava a mensagem no outbox. O e-mail sai pelo relay, com retry.
3. O link leva a `WEB_URL/redefinir-senha?token=…`. A página pede a senha nova e faz POST com o token (scanners de e-mail seguem links GET).
4. `POST /auth/reset-password` chama `PasswordResetService.reset(token, senha)`, que grava o hash novo, invalida os outros links e derruba todas as sessões do usuário. Trocar a senha por qualquer caminho também invalida os links já enviados.

O link vai no payload da mensagem do outbox até o e-mail sair, normalmente por segundos. Numa dead letter, ele fica até alguém apagar, mas já terá expirado depois de 1h.

### Rotas

| Rota                         | Acesso  | O que faz                                                                                                                                           |
| ---------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /auth/login`           | Pública | Confere e-mail e senha e grava o cookie. 200 com `{ user }`; 401 com a mesma mensagem para e-mail sem conta, senha errada e inativo.                |
| `POST /auth/logout`          | Pública | Encerra a sessão deste navegador e apaga o cookie. Sempre 204, também com a sessão já expirada.                                                     |
| `GET /auth/me`               | Logado  | O usuário logado: `{ user }`. 401 sem sessão.                                                                                                       |
| `POST /auth/forgot-password` | Pública | Sempre 202, sem corpo, exista o e-mail ou não. O link sai pelo outbox.                                                                              |
| `POST /auth/reset-password`  | Pública | Troca a senha com o token do link: 204, ou 400 para link inválido, expirado ou já usado. Derruba todas as sessões do usuário.                       |
| `POST /auth/first-access`    | Pública | Primeiro acesso: define a senha com o token do e-mail de cadastro, ativa o usuário e grava o cookie. 200 com `{ user }`, ou 400 para link inválido. |

O `{ user }` do login, do primeiro acesso e do `/auth/me` leva `companies`: as empresas **ativas** vinculadas ao usuário, em ordem de nome. Vazio para um usuário do RH: o web avisa que ele procure a TI.

O login e o primeiro acesso também definem a empresa ativa (cookie `__Host-company`), e o logout a apaga. Veja [Empresa ativa e escopo por empresa](#empresa-ativa-e-escopo-por-empresa).

Os corpos e as respostas seguem os contratos de `@rh/contracts` (`signInRequestSchema`, `sessionResponseSchema`, `forgotPasswordRequestSchema`, `resetPasswordRequestSchema`). A senha nova tem pelo menos 8 caracteres (`MIN_PASSWORD_LENGTH`) e até 4096 bytes em UTF-8 (`fitsPasswordHash`, o limite do hash).

- **Login:** o `AuthenticateUserService` confere a senha e o `SignInService.signIn()` do pacote grava o cookie, apaga a sessão anterior do navegador (session fixation) e recusa um login vindo de outra origem (403).
- **Reset:** depois de trocar a senha, o usuário entra de novo pelo login. O reset não abre sessão.
- **Validação:** o `ValidationPipe` global (`src/infra/configure-app.ts`) valida o corpo pelos DTOs, com `whitelist: true`: campos fora do DTO são descartados, como o Zod faz no web. Corpo inválido: 400.

### Rate limiting

Com o [`@nestjs/throttler`](https://docs.nestjs.com/security/rate-limiting) (`src/infra/http/throttling.ts`):

| Rota                                                         | Limite                                                       |
| ------------------------------------------------------------ | ------------------------------------------------------------ |
| `/auth/login`, `/auth/reset-password` e `/auth/first-access` | 10 por minuto, por IP                                        |
| `/auth/forgot-password`                                      | 5 a cada 15 minutos por IP, e 3 por hora para o mesmo e-mail |

- Passou do limite: 429. O limite por e-mail vale exista a conta ou não, então o 429 não revela quem tem conta. Ele impede que alguém trocando de IP encha a caixa de uma pessoa com links.
- O login não tem limite por conta: ele deixaria qualquer um bloquear o login de outra pessoa errando a senha dela.
- **IP do cliente:** vem do `X-Forwarded-For`, com `trust proxy` em 1 (`configure-app.ts`). Isso supõe **exatamente um proxy** na frente do server (o load balancer):
  - Com o server exposto direto, o cliente escolhe o próprio IP no cabeçalho e escapa do limite.
  - Com dois proxies (CDN + load balancer), todos os clientes contam como o IP da CDN.
  - Ajuste o `trust proxy` ao deploy.
- O contador fica na memória do processo: com mais de uma instância, cada uma conta o seu. Para várias instâncias, troque o storage do throttler por um compartilhado (Redis).

### Seed do administrador

`npm run db:seed -w server` cria o administrador inicial com `SEED_ADMIN_NAME`, `SEED_ADMIN_EMAIL` e `SEED_ADMIN_PASSWORD` (mínimo de 8 caracteres). Pode rodar mais de uma vez: se o e-mail já existe, nada muda, nem a senha. Em produção, depois do build: `node dist/infra/seed/main`.

### Configuração

| Variável                                                     | Para quê                                                                                                         |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `WEB_URL`                                                    | Origem do web (`https://app.empresa.com.br`). CORS, origem confiável para o cookie e base dos links dos e-mails. |
| `SEED_ADMIN_NAME`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | Admin inicial. Só o seed exige.                                                                                  |

O web e a API precisam estar no **mesmo site** (ex.: `app.empresa.com.br` e `api.empresa.com.br`), senão o navegador não manda o cookie `SameSite=Lax`.

Se o seu `.env` é anterior à autenticação, copie para ele `WEB_URL` e as `SEED_ADMIN_*` do `.env.example`. Sem `WEB_URL`, o server não sobe.

## Armazenamento de arquivos (S3)

Os documentos dos colaboradores ficam em um bucket **privado**, compatível com S3: AWS S3 ou Cloudflare R2 em produção, o SeaweedFS do docker-compose em dev. Nenhum arquivo é público, e a leitura é sempre por URL assinada de curta duração.

| Camada    | Arquivo                                                                                    |
| --------- | ------------------------------------------------------------------------------------------ |
| Contrato  | `src/domain/shared/application/storage/file-storage.ts`                                    |
| Infra     | `src/infra/storage/disk-file-storage.ts`, sobre o [`@nestjs/storage`][nestjs-storage]      |
| Módulo    | `src/infra/storage/file-storage.module.ts` (importe para injetar o `FileStorage`)          |
| Env       | `src/infra/storage/s3-disk-options.ts`: transforma as variáveis `S3_*` nas opções do disco |
| In-memory | `test/storage/in-memory-file-storage.ts`                                                   |
| Teste e2e | `test/infra/storage/disk-file-storage.e2e-spec.ts`                                         |

[nestjs-storage]: https://docs.nestjs.com/application/file-storage

O contrato `FileStorage` tem três métodos:

- `upload(key, body, contentType)`: grava o arquivo, ou sobrescreve se a chave já existir. O upload passa pelo server (arquivos de até 10 MB), que valida tipo e tamanho antes de gravar.
- `getSignedDownloadUrl(key, expiresInSeconds)`: URL de leitura temporária, de no máximo 7 dias (limite do S3). Ela não confere se o arquivo existe: para uma chave que não existe, a URL responde 404.
- `delete(key)`: apaga o arquivo. Apagar uma chave que não existe não é erro.

O mesmo código atende os três provedores: só o `.env` muda.

| Provedor      | `S3_ENDPOINT`                                   | `S3_REGION`                    |
| ------------- | ----------------------------------------------- | ------------------------------ |
| AWS S3        | vazio ou ausente                                | região do bucket (`sa-east-1`) |
| Cloudflare R2 | `https://<account-id>.r2.cloudflarestorage.com` | `auto`                         |
| SeaweedFS     | `http://localhost:8333`                         | `us-east-1`                    |

- Com `S3_ENDPOINT`, o bucket vai no path da URL (`endpoint/bucket/key`). Sem ele, vai no host da AWS (`bucket.s3.<região>.amazonaws.com`).
- Na AWS e no R2, crie o bucket antes, sem acesso público. A credencial precisa de `GetObject`, `PutObject`, `DeleteObject` e `ListBucket`. Sem `ListBucket`, a leitura de uma chave inexistente devolve 403 em vez de 404.
- Em dev, o SeaweedFS cria o bucket no primeiro upload.
- Se o seu `.env` é anterior ao storage, copie para ele as variáveis `S3_*` do `.env.example`. Sem elas, o server não sobe.

## Empresas

Os services do cadastro de empresas (#20) ficam em `src/domain/companies/application/services/`:

| Service                      | O que faz                                                                      |
| ---------------------------- | ------------------------------------------------------------------------------ |
| `CreateCompanyService`       | Cria a empresa, ativa e sem logo. CNPJ inválido ou já cadastrado é recusado.   |
| `EditCompanyService`         | Troca nome e CNPJ, com as mesmas validações.                                   |
| `ChangeCompanyStatusService` | Ativa ou desativa. Empresa não é excluída.                                     |
| `GetCompanyService`          | Busca pelo id.                                                                 |
| `ListCompaniesService`       | Lista paginada (20 por página, até 100), filtrando por parte do nome e status. |
| `UploadCompanyLogoService`   | Grava a logo no storage e apaga a anterior.                                    |

- **CNPJ** (value object `Cnpj`): aceita o numérico e o **alfanumérico** que a Receita emite desde julho de 2026 (12 caracteres de letras e números, mais 2 dígitos verificadores numéricos). Fica guardado sem pontuação e em maiúsculas; `cnpj.formatted` devolve `12.ABC.345/01DE-35`.
- **Logo:** PNG, JPG ou WebP, até 2 MB. O tipo é conferido pelo conteúdo do arquivo, não só pelo `content-type` enviado. Cada envio vai para uma chave nova (`companies/<id>/logo-<uuid>.<ext>`), e a anterior só é apagada depois que a empresa foi salva com a nova.
- **Ordem alfabética:** a coluna `companies.name` usa a collation `pt-BR-x-icu`, então maiúsculas e acentos não mudam a ordem ("alfa", "Árvore", "Bravo"). Ela precisa do PostgreSQL com ICU, como as imagens oficiais e os serviços gerenciados.
- **Alterações simultâneas:** o `PrismaCompaniesRepository` só grava se a empresa não mudou desde que foi lida (travamento otimista pelo `updated_at`). Se mudou, o save é recusado com `ConcurrentUpdateError` (409), em vez de sobrescrever a outra alteração (ex.: uma edição regravando a logo antiga depois de uma troca de logo). Um CNPJ repetido, mesmo numa corrida entre dois cadastros, vira `CompanyAlreadyExistsError` (409).
- **Busca por nome:** literal. `%` e `_` não funcionam como curingas.

### Rotas

Todas só para administradores (`@AdminOnly()` no `CompaniesController`): 401 sem sessão, 403 para quem não é admin. Não há exclusão.

| Rota                          | O que faz                                                                                           |
| ----------------------------- | --------------------------------------------------------------------------------------------------- |
| `POST /companies`             | Cria. 201 com `{ company }`.                                                                        |
| `GET /companies`              | Lista: `?page=1&perPage=20&name=acme&status=active`. 200 com `{ companies, total, page, perPage }`. |
| `GET /companies/:id`          | Busca. 404 se não existe.                                                                           |
| `PUT /companies/:id`          | Edita nome e CNPJ.                                                                                  |
| `PATCH /companies/:id/status` | Ativa ou desativa: `{ "isActive": false }`.                                                         |
| `PUT /companies/:id/logo`     | Envia a logo (multipart, campo `logo`). Apaga a anterior do storage.                                |

- **Contratos:** `companyRequestSchema`, `changeCompanyStatusRequestSchema`, `listCompaniesQuerySchema`, `companyResponseSchema` e `companyListResponseSchema`, no `@rh/contracts`.
- **Erros:** dados inválidos (CNPJ, nome, logo) dão 400 com a mensagem do domínio; empresa que não existe dá 404; CNPJ de outra empresa dá 409. Um save recusado pelo travamento otimista também dá 409 (`ConcurrentUpdateErrorFilter`, global).
- **Na resposta**, o `cnpj` vem sem máscara e a `logoUrl` é uma URL assinada que expira em 1h (`CompanyLogoUrls`). O web não deve guardar a URL: pede a empresa de novo.
- **Upload:** o multer guarda o arquivo em memória e para de ler acima de 2 MB. O `LogoTooLargeFilter` troca o 413 do Nest por 400, como os outros erros da logo. Os limites ficam escritos no contrato e no domínio, e `company-limits.spec.ts` confere que são iguais.

## Usuários

Os services do gerenciamento de usuários (#23) ficam em `src/domain/users/application/services/`. Só administradores os usam.

| Service                      | O que faz                                                                                                  |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `CreateUserService`          | Cadastra pendente, sem senha, com as empresas, e manda o link de primeiro acesso.                          |
| `EditUserService`            | Troca nome, e-mail, perfil de administrador e empresas.                                                    |
| `ChangeUserStatusService`    | Ativa ou desativa. Desativar encerra as sessões do usuário. Usuário não é excluído.                        |
| `ResendFirstAccessService`   | Manda um link novo. O anterior deixa de valer na hora.                                                     |
| `GetUserService`             | Busca pelo id.                                                                                             |
| `ListUsersService`           | Lista paginada (20 por página, até 100), filtrando por parte do nome ou do e-mail, status e empresa.       |
| `CompleteFirstAccessService` | O usuário define a senha com o token do link: o link é gasto e ele passa a `ACTIVE`. A rota abre a sessão. |

- **Status:** `PENDING_FIRST_ACCESS` (cadastrado, sem senha), `ACTIVE` (entra) e `INACTIVE` (desativado). Só `ACTIVE` faz login, recebe link de reset de senha e passa do guard. Desativar derruba o link de primeiro acesso pendente; reativar quem nunca definiu a senha volta para `PENDING_FIRST_ACCESS` e manda um link novo.
- **Primeiro acesso:**
  1. O link (`WEB_URL/primeiro-acesso?token=…`) vale 48h e uma vez. O token tem 256 bits aleatórios; no banco fica só o SHA-256 (`users.first_access_token_hash`).
  2. O cadastro gera o evento `UserCreated` e o reenvio, o `FirstAccessResent`. Os dois vão para o outbox na transação do save, e o `SendFirstAccessEmailHandler` manda o e-mail `first-access`.
  3. O handler só manda o link que ainda vale: nada sai se, enquanto o envio esperava, o usuário definiu a senha, foi desativado, teve o e-mail trocado, recebeu um link mais novo ou o link venceu.
  4. Como no reset, o token fica no payload do outbox até o e-mail sair.
- **Trocar o e-mail** invalida o link pendente, que foi para o endereço anterior. Quem ainda está pendente recebe outro no endereço novo.
- **Empresas:** o agregado guarda os ids numa `WatchedList` (`UserCompanyList`), e o `PrismaUsersRepository` grava só os vínculos adicionados e removidos (`user_companies`). Um vínculo novo só pode ser com empresa ativa (`InvalidUserCompaniesError`). Um vínculo antigo com uma empresa desativada depois continua.
- **O admin não se tranca para fora:** não desativa o próprio usuário nem tira o próprio perfil de administrador (`NotAllowedError`), também com o id da URL em maiúsculas. Isso não cobre dois admins tirando o perfil um do outro ao mesmo tempo: o travamento otimista é por usuário. Se todos perderem o acesso, um admin volta pelo banco.
- **Alterações simultâneas:** como nas empresas, o `PrismaUsersRepository` usa travamento otimista pelo `updated_at` (`ConcurrentUpdateError`, 409). É isso que impede o mesmo link de primeiro acesso de ser usado duas vezes ao mesmo tempo. Um e-mail repetido, mesmo numa corrida, vira `UserAlreadyExistsError` (409).

### Rotas de usuários

Todas só para administradores (`@AdminOnly()` no `UsersController`): 401 sem sessão, 403 para quem não é admin. Não há exclusão.

| Rota                                  | O que faz                                                                                                            |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `POST /users`                         | Cadastra pendente e manda o link de primeiro acesso. 201 com `{ user }`.                                             |
| `GET /users`                          | Lista: `?page=1&perPage=20&search=maria&status=pending&companyId=<uuid>`. 200 com `{ users, total, page, perPage }`. |
| `GET /users/:id`                      | Busca. 404 se não existe.                                                                                            |
| `PUT /users/:id`                      | Edita nome, e-mail, `isAdmin` e `companyIds`.                                                                        |
| `PATCH /users/:id/status`             | Ativa ou desativa: `{ "isActive": false }`. Desativar encerra as sessões na hora.                                    |
| `POST /users/:id/resend-first-access` | Link novo; o anterior deixa de valer. 204.                                                                           |

- **Contratos:** `userRequestSchema`, `changeUserStatusRequestSchema`, `listUsersQuerySchema`, `userResponseSchema`, `userListResponseSchema` e `firstAccessRequestSchema`, no `@rh/contracts`.
- **Na resposta:** `status` é `pending`, `active` ou `inactive`, e `companies` traz `{ id, name, isActive }` em ordem de nome (uma consulta só para a página toda, `UserCompanies`). Nunca leva a senha nem o link.
- **Erros:**
  - 400: dados inválidos, ou empresa inexistente ou inativa;
  - 403: o admin desativando a si mesmo ou tirando o próprio perfil;
  - 404: usuário que não existe;
  - 409: e-mail de outro usuário, reenvio para quem já fez o primeiro acesso ou está inativo, e alteração simultânea.

## Empresa ativa e escopo por empresa

O usuário do RH trabalha numa empresa por vez, escolhida no seletor da sidebar (#25). Todo dado do RH (templates da empresa, colaboradores, solicitações) pertence a uma empresa e só aparece nela.

### Empresa ativa

- **Onde fica:** num cookie httpOnly do server, `__Host-company` (Secure, SameSite=Lax, Path=/, 30 dias). Todas as abas do navegador ficam na mesma empresa; outro navegador tem a sua. O cookie só guarda a escolha: vínculo e status são conferidos a cada requisição, então trocar o valor dele não dá acesso a nada.
- **"Disponível":** a empresa está vinculada ao usuário e ativa. Ser admin não muda isso: dá acesso às telas da TI, não aos dados de todas as empresas.
- **No login e no primeiro acesso:** a empresa ativa é a última usada, se ainda estiver disponível. Senão, a primeira disponível, em ordem de nome. Sem nenhuma, fica sem empresa e o cookie é apagado. O logout também apaga o cookie.
- **Última usada:** a coluna `users.last_company_id`, gravada ao trocar de empresa. É uma preferência, não um dado do cadastro: `UsersRepository.saveLastCompany` grava só ela, sem mexer no `updated_at`. Assim trocar de empresa não dá conflito com a edição de um admin, e o `save` dessa edição não desfaz a troca.

| Service                      | O que faz                                                                                           |
| ---------------------------- | --------------------------------------------------------------------------------------------------- |
| `GetActiveCompanyService`    | Empresas disponíveis e a ativa: a selecionada no navegador → a última usada → a primeira → nenhuma. |
| `SwitchActiveCompanyService` | Troca para uma empresa disponível (senão `NotAllowedError`) e a grava como última usada.            |
| `CheckCompanyAccessService`  | A cada requisição do RH: a empresa ativa está vinculada ao usuário e ativa? Usado pelo guard.       |

### Rotas

| Rota                     | O que faz                                                                                                                                                                        |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /me/companies`      | `{ companies: [{ id, name, logoUrl }], activeCompanyId }`. Se a selecionada não estiver mais disponível (ou faltar o cookie), resolve outra pela regra e grava o cookie de novo. |
| `PUT /me/active-company` | `{ "companyId": "<uuid>" }`. Troca a empresa e devolve o mesmo formato. 403 para empresa não vinculada, desativada ou que não existe.                                            |

Contratos: `myCompaniesResponseSchema`, `switchActiveCompanyRequestSchema` e `activeCompanyUnavailableErrorSchema`, no `@rh/contracts`.

### Escopo nas rotas do RH

Todo controller com dados do RH usa `@CompanyScoped()` e recebe a empresa com `@ActiveCompany()` (`src/infra/http/company-scope/`; importe o `CompanyScopeModule` no módulo dos controllers):

```ts
@CompanyScoped()
@Controller('/employees')
export class EmployeesController {
  @Get(':id')
  async get(@ActiveCompany() companyId: string, @Param('id') id: string) {
    const result = await this.getEmployee.execute({
      companyId,
      employeeId: id,
    });
    // ...
  }
}
```

- **O guard (`CompanyScopeGuard`):** roda depois do guard da sessão, que lê o usuário do banco a cada requisição. Confere a empresa do cookie com o `CheckCompanyAccessService`. Desvincular o usuário ou desativar a empresa corta o acesso já na próxima requisição.
- **Toda rota do RH precisa do `@CompanyScoped()`:** o escopo não é aplicado por padrão. Uma rota do RH sem o guard fica sem escopo; o `@ActiveCompany()` sem o guard falha (500), mas só se a rota o usar.
- **O 403:** sem empresa selecionada, ou com uma empresa indisponível, a resposta é 403 com `code: "ACTIVE_COMPANY_UNAVAILABLE"` (`activeCompanyUnavailableErrorSchema`). O web reconhece pelo `code`, busca o `GET /me/companies` (que cai na próxima empresa disponível) e recarrega a tela.
- **Abas desatualizadas (409):** o cookie é um só para todas as abas. Se o usuário troca de empresa numa aba, outra aba ainda mostra a anterior. Por isso o web manda em toda requisição do RH a empresa que a tela mostra, no cabeçalho `X-Active-Company` (`ACTIVE_COMPANY_HEADER`). Se ela não for a do cookie, a resposta é 409 com `code: "ACTIVE_COMPANY_CHANGED"` (`activeCompanyChangedErrorSchema`), e nada é lido nem gravado na empresa que a tela não mostra. O web então recarrega a tela na empresa atual. Sem o cabeçalho (ex.: curl), vale só o cookie.
- **Convenção para services e repositórios do RH:** eles **sempre** recebem o `companyId` e filtram por ele, inclusive na busca por id (`findById(companyId, id)`, nunca só pelo id). Um registro de outra empresa é tratado como inexistente: 404, não 403, para não revelar que o id existe. O guard garante que o usuário pode trabalhar na empresa; o filtro garante que o dado é dela. Um sem o outro não basta.
- **Teste:** `test/infra/http/active-company.e2e-spec.ts` mostra a convenção numa rota de teste. Cada controller do RH deve ter um e2e garantindo que os dados de uma empresa não aparecem na outra.

## Templates de documentação

O RH monta templates com os documentos que costuma pedir ("Documentação Básica", "Documentação Médica"), para pré-preencher a solicitação de documentação (#28). Usar um template **copia** os documentos para a solicitação: editar ou excluir o template não muda as solicitações já criadas.

- **Dois escopos:** o **global** (`company_id` nulo) é mantido só pela TI e aparece, somente leitura, para o RH de todas as empresas. O **da empresa** é mantido pelo RH da empresa ativa e só aparece nela.
- **Agregado `DocumentTemplate`** (`src/domain/document-templates/`): nome e documentos em ordem. Cada documento (`DocumentTemplateItem`) tem label, chave, instrução opcional e quantidade máxima de arquivos.
- **Regras do agregado** (`DocumentTemplate.new` e `edit`, que recusam sem mudar nada):
  - nome com algum caractere, até 200;
  - de 1 a 50 documentos;
  - label até 200; instrução até 1000 (vazia vira `null`); de 1 a 10 arquivos (padrão 1);
  - chave no formato do value object **`DocumentKey`** (`src/domain/shared/enterprise/`: minúsculas, números, `_` e `-`, até 100), sem repetir no template. O `DocumentKey` fica no `shared` porque a solicitação de documentação também vai usar.
- **Nome único no escopo,** sem diferenciar maiúsculas e espaços repetidos (`DocumentTemplate.nameKey`, coluna `name_key`). O service confere antes de gravar, e o banco garante numa corrida:
  - `@@unique([companyId, nameKey])` para os da empresa;
  - um índice único parcial (`WHERE company_id IS NULL`) para os globais, porque no Postgres `NULL` nunca se repete num índice único. O índice parcial usa a preview feature `partialIndexes` do Prisma, ligada no `schema.prisma`.
- **Editar a lista:** o `PUT` manda a lista inteira, na ordem nova. Um documento com `id` altera o que já existe (o id continua o mesmo), um sem `id` é novo, e os que faltam são removidos. Um `id` que não está no template dá 409 (`ConcurrentUpdateError`): o mais provável é a tela ter sido aberta antes de outra pessoa remover o documento.
- **Limite: tela aberta há muito tempo.** O `PUT` não leva a versão que a tela leu. Se outra pessoa salvou o template depois que a tela abriu (sem remover documentos), o `PUT` da tela antiga grava por cima, inclusive removendo um documento que a outra pessoa adicionou. É o mesmo comportamento das empresas e dos usuários.
- **Gravação:** os documentos ficam numa `WatchedList` (`DocumentTemplateItemList`). Os itens são imutáveis: alterar troca o item por outro de mesmo id. Assim o `PrismaDocumentTemplatesRepository` grava só a diferença: apaga os removidos, altera os que mudaram (inclusive só de posição) e insere os novos.
- **Chave única sem índice no banco:** trocar a chave de dois documentos num save passaria por um estado repetido. Quem garante é o agregado, com o travamento otimista do template (`updated_at`, `ConcurrentUpdateError`, 409): dois saves que rodam ao mesmo tempo não se misturam. O save de um template que outra requisição excluiu também dá 409.
- **Excluir** apaga de verdade, com os documentos (`ON DELETE CASCADE`).
- **Ordem alfabética:** a coluna `document_templates.name` usa a collation `pt-BR-x-icu`, como a das empresas.

| Service                         | O que faz                                                                         |
| ------------------------------- | --------------------------------------------------------------------------------- |
| `CreateDocumentTemplateService` | Cria no escopo (`companyId` nulo: global).                                        |
| `EditDocumentTemplateService`   | Troca o nome e a lista de documentos. Na empresa, um global dá `NotAllowedError`. |
| `DeleteDocumentTemplateService` | Exclui. Na empresa, um global dá `NotAllowedError`.                               |
| `GetDocumentTemplateService`    | Busca: na empresa, os dela e os globais; na TI, só os globais.                    |
| `ListDocumentTemplatesService`  | Lista paginada (20 por página, até 100), pelo nome, com filtro por parte do nome. |

### Rotas de templates

| Rota                                    | Quem                  | O que faz                                                                                              |
| --------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------ |
| `POST /global-document-templates`       | admin (`@AdminOnly`)  | Cria um global. 201 com `{ template }`.                                                                |
| `GET /global-document-templates`        | admin                 | Lista os globais: `?page=1&perPage=20&name=basica`. 200 com `{ templates, total, page, perPage }`.     |
| `GET /global-document-templates/:id`    | admin                 | Busca um global.                                                                                       |
| `PUT /global-document-templates/:id`    | admin                 | Edita um global.                                                                                       |
| `DELETE /global-document-templates/:id` | admin                 | Exclui um global. 204.                                                                                 |
| `POST /document-templates`              | RH (`@CompanyScoped`) | Cria um template da empresa ativa.                                                                     |
| `GET /document-templates`               | RH                    | Lista os globais e os da empresa, juntos, pelo nome. Cada um vem com `scope: "global"` ou `"company"`. |
| `GET /document-templates/:id`           | RH                    | Busca um global ou da empresa.                                                                         |
| `PUT /document-templates/:id`           | RH                    | Edita um da empresa. Um global dá 403.                                                                 |
| `DELETE /document-templates/:id`        | RH                    | Exclui um da empresa. Um global dá 403. 204.                                                           |

- **Contratos:** `documentTemplateRequestSchema`, `listDocumentTemplatesQuerySchema`, `documentTemplateResponseSchema` e `documentTemplateListResponseSchema`, no `@rh/contracts`. O schema do corpo já recusa chave repetida, com o erro no campo `key` do documento repetido. O DTO faz o mesmo (`@ArrayUnique`), e o teste de paridade confere. Os limites ficam escritos no contrato e no domínio, e `document-template-limits.spec.ts` confere que são iguais.
- **Erros:**
  - 400: dados inválidos (as regras acima), um documento enviado duas vezes, ou um `id` de documento num template novo;
  - 403: o RH alterando ou excluindo um global, quem não é admin nas rotas globais, e a empresa ativa indisponível (`ACTIVE_COMPANY_UNAVAILABLE`);
  - 404: template que não existe, de outra empresa, ou de empresa pelas rotas globais;
  - 409: nome repetido no escopo, alteração simultânea, documento que não está mais no template e aba desatualizada (`ACTIVE_COMPANY_CHANGED`).
- **Testes:** `test/infra/http/document-templates.e2e-spec.ts` garante que o template de uma empresa não aparece na outra e que o global é só leitura para o RH. `test/infra/database/prisma-document-templates-repository.e2e-spec.ts` confere a gravação só da diferença, a troca de chaves e os índices únicos.

## Project setup

```bash
$ npm install
```

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Testes

Os testes usam [Jest](https://jestjs.io) com [ts-jest](https://kulshekhar.github.io/ts-jest/). Comandos, a partir da raiz do monorepo:

| Comando                        | O que faz                                                 |
| ------------------------------ | --------------------------------------------------------- |
| `npm test -w server`           | Roda os testes unitários.                                 |
| `npm run test:watch -w server` | Roda os testes unitários a cada alteração.                |
| `npm run test:e2e -w server`   | Roda os testes e2e.                                       |
| `npm run test:cov -w server`   | Roda unitários e e2e e gera a cobertura em `coverage/`.   |
| `npm run test:debug -w server` | Roda os testes com o inspector do Node (`--inspect-brk`). |

### Onde fica cada teste

| Tipo     | Onde                                                         | Exemplo                             |
| -------- | ------------------------------------------------------------ | ----------------------------------- |
| Unitário | Ao lado do arquivo testado, em `src/`, com sufixo `.spec.ts` | `src/infra/env/env.service.spec.ts` |
| E2E      | Na pasta `test/`, com sufixo `.e2e-spec.ts`                  | `test/app.e2e-spec.ts`              |

Os dois tipos são `projects` do mesmo `jest.config.ts` (`unit` e `e2e`), e os scripts escolhem qual rodar com `--selectProjects`.

### Escrevendo testes

- `describe`, `it`, `expect`, `beforeEach`, `jest` etc. são **globais**: não precisa importar. Os tipos vêm de `"types": ["node", "jest"]` no `tsconfig.json`.
- **Unitário:** monte só o provider testado com `Test.createTestingModule` e troque as dependências por mocks:

  ```ts
  const moduleRef = await Test.createTestingModule({
    providers: [EnvService, { provide: ConfigService, useValue: { get } }],
  }).compile();

  service = moduleRef.get(EnvService);
  ```

- **E2E:** suba o `AppModule` inteiro, faça as requisições com [supertest](https://github.com/ladjs/supertest) e feche a aplicação no `afterAll`:

  ```ts
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  app = moduleRef.createNestApplication();
  await app.init();

  await request(app.getHttpServer()).get('/health').expect(200);
  ```

- **Lint nos testes:** o preset `nest` desliga `unbound-method` e as regras `no-unsafe-*` nos arquivos de teste, porque `expect(service.metodo)` e `response.body` (que é `any`) geram falsos positivos. As demais regras valem normalmente.
- **Cobertura:** os próprios testes e o `src/infra/main.ts` (bootstrap) ficam fora do relatório.

### Ambiente dos testes

- Os testes exigem **Node.js 24.9 ou superior** (o mesmo do CI). Os pacotes do Nest são só ESM, e o Jest só os carrega via `require(esm)` a partir dessa versão. Em versões menores, os testes falham com `Must use import to load ES Module`.
- Os testes não leem o `.env`. O `test/setup-env.ts` sempre define `NODE_ENV=test` e um `DATABASE_URL` de teste, mesmo que o shell já tenha um `DATABASE_URL` exportado.
- **Os unitários não usam banco, SMTP nem storage.** Os **e2e** precisam do PostgreSQL, do Mailpit e do SeaweedFS do docker-compose (`npm run services:up` na raiz) e do Prisma Client gerado (`npm run db:generate -w server`).
- **E-mail nos testes:** troque o transporte pelo `InMemoryMailTransport` do `@nestjs/mail` (`.overrideProvider(MailTransport).useValue(mailbox)`) e confira com `mailbox.assertSent({ to, mail })` e `assertNotSent()`. Para simular uma falha do provedor, use `mailbox.failNext(erro)`. Só um e2e envia de verdade, para o Mailpit (`http://localhost:8025`, ou o `TEST_MAILPIT_URL`; o SMTP é o `TEST_SMTP_URL`).
- **Outbox nos testes:** o relay não roda sozinho (`OUTBOX_RELAY=off`). O teste entrega as mensagens com `await relay.runOnce()`. Para passar do tempo de espera do retry, adiante o `Date.now()` (veja `test/infra/mail/email-outbox.e2e-spec.ts`). Os arquivos e2e dividem o banco, então confira só as mensagens da `key` do próprio teste.
- **Storage nos e2e:** os testes gravam no bucket `rh-test` do SeaweedFS (`http://localhost:8333`, ou o `TEST_S3_ENDPOINT`). Cada teste usa chaves próprias (`e2e/<uuid>/...`) e apaga o que gravou.
- **Cada execução dos e2e usa um banco próprio.** O `test/e2e/global-setup.ts` cria um banco `rh_e2e_<uuid>` no servidor de testes e aplica as migrations nele. O `test/e2e/global-teardown.ts` apaga esse banco no final. O banco de dev nunca é tocado.
- O servidor de testes padrão é `postgresql://rh:rh@localhost:5432/rh`, o do docker-compose. Para usar outro, defina `TEST_DATABASE_URL`. O usuário precisa de permissão para criar bancos.
- Os arquivos e2e rodam **um de cada vez** (`--runInBand`), no mesmo banco. Em paralelo, o `relay.runOnce()` de um arquivo entregaria as mensagens do outbox de outro, que não tem consumidor para elas. Mesmo em série, use dados únicos em cada teste (ex.: um CNPJ diferente por teste): o banco não é limpo entre os arquivos.
- **Ao adicionar uma variável obrigatória no `envSchema`**, defina um valor para ela no `test/setup-env.ts`. Sem isso, o e2e falha ao subir o `AppModule`.

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ npm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Observability

In production applications, observability is essential for understanding how your system behaves, detecting issues early, and maintaining reliable performance.

[NestJS Observe](https://observe.nestjs.com) automatically instruments your NestJS application, giving you deep visibility into your system with minimal setup:

- **Distributed tracing:** Follow requests across services and understand how they flow through your system.
- **Waterfall analysis:** Visualize request execution and identify slow operations, bottlenecks, and unexpected delays.
- **Performance analysis:** Analyze application performance in real time and quickly pinpoint areas that need optimization.
- **Metrics:** Track key application and infrastructure metrics to understand system health and performance trends.
- **Logging:** Centralize and correlate logs with traces and other telemetry to make debugging easier.
- **Error tracking:** Detect errors quickly and investigate their root causes with the surrounding context.
- **SLA monitoring:** Track service-level objectives and identify when your application is approaching or exceeding defined thresholds.
- **Alarms and alerts:** Set up alerts for critical errors, performance degradation, SLA violations, and other anomalies so your team can react quickly.

To add it to this project, run this and approve the code it prints at [observe.nestjs.com/link](https://observe.nestjs.com/link) - signing up for free if you have no account:

```bash
$ npx @nestjs/observe link
```

It installs `@nestjs/observe`, wires it into `AppModule` and `main.ts`, and writes the app key and secret into `.env`, which every `nest start` script (`start`, `start:dev`, `start:debug`) then loads. In production, set `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` in the environment instead.

Or do it by hand:

```bash
$ npm install @nestjs/observe
```

Then follow the [setup guide](https://docs.nestjs.com/observability/sdk) - it takes a single import and an app key.

The free plan needs no payment details and covers 300,000 events a month. You can also browse the [live demo](https://www.observe-demo.nestjs.com/dashboard) first - the whole dashboard over a busy service's data, with nothing to install.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Auto-instrument your application with [NestJS Observe](https://observe.nestjs.com). Distributed tracing, metrics, and logging made easy. Error tracking and performance monitoring for your NestJS applications.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).
