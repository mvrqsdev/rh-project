# web

Frontend em Next.js 16 (App Router, Cache Components). Antes de mexer, leia o [AGENTS.md](AGENTS.md): esta versão do Next tem mudanças em relação ao que costuma aparecer em exemplos.

## Rodando

A partir da raiz do monorepo, com o server rodando (veja o [README da raiz](../../README.md#ambiente-de-desenvolvimento)):

```bash
cp packages/web/.env.example packages/web/.env
npm run dev:web    # http://localhost:3000
```

| Variável  | O que é                                                                                                          |
| --------- | ---------------------------------------------------------------------------------------------------------------- |
| `API_URL` | Endereço do server, só a origem (`http://localhost:4000`). Lida no `next dev` e no `next build`, não em runtime. |

## Como o web fala com a API

O navegador chama `/api/*` no próprio web, e o rewrite do `next.config.ts` repassa ao server (`/api/auth/me` → `API_URL/auth/me`).

- **Cookie no domínio do web:** a sessão é o cookie `__Host-sid` (httpOnly), gravado pelo server. Passando pelo web, ele fica no domínio do web, e o `proxy.ts` consegue ver se existe.
- **CSRF:** o server só aceita POST, PUT, PATCH e DELETE com a origem do `WEB_URL`. O navegador manda a origem do web, que é a mesma.
- **IP do cliente:** o Next não acrescenta o `X-Forwarded-For` ao repassar. O server usa o IP no rate limit do login. Em produção, ponha o web atrás de um proxy (load balancer) que grave o `X-Forwarded-For`: o Next repassa o cabeçalho e o server confia em um salto (`trust proxy`). Sem isso, todos os acessos contam como um IP só. E o web não pode ficar acessível direto, sem esse proxy na frente: quem chega direto escolhe o próprio `X-Forwarded-For` e escapa do limite por IP.

O cliente fica em `src/lib/api/client.ts` (`apiFetch`):

- Valida a resposta com o schema do `@rh/contracts`.
- Transforma erro em `ApiError`, com o `status` e a mensagem do server. Para 429, 5xx e falha de rede, usa uma mensagem própria em português.
- Num 401, a sessão caiu (expirou, logout em outro lugar, usuário desativado): chama o logout para apagar o cookie e vai para `/login?expired=1&next=<página atual>`. O `expired=1` faz o `proxy.ts` abrir o login mesmo que o logout tenha falhado e o cookie continue lá; sem ele, login e início se mandariam um para o outro. O login usa `onUnauthorized: 'throw'`, porque lá o 401 é senha errada.

## Autenticação

| Página             | O que faz                                                                                                |
| ------------------ | -------------------------------------------------------------------------------------------------------- |
| `/login`           | E-mail e senha. Volta para o `?next=` (só caminhos deste site) ou para o início.                         |
| `/esqueci-senha`   | Pede o link por e-mail. A mensagem é a mesma exista a conta ou não.                                      |
| `/redefinir-senha` | Aberta pelo link do e-mail (`?token=…`). Senha nova com confirmação; depois, o usuário entra pelo login. |

- **Proteção de rotas (`src/proxy.ts`):** sem o cookie de sessão, toda página fora das acima vai para o login. Com o cookie, `/login` e `/esqueci-senha` vão para o `?next=` ou o início. A conferência é otimista: quem decide se a sessão vale é o server, a cada requisição.
- **Safari em dev:** o cookie `__Host-sid` é `Secure`, e o Safari não o grava em `http://localhost`. Use Chrome ou Firefox em dev, ou HTTPS local.
- **Cache Components:** `useSearchParams`, `usePathname` e `useParams` suspendem em páginas que não são estáticas. Ponha o componente que os usa dentro de um `<Suspense>` pequeno, como os links da sidebar, e não em volta do layout inteiro: sem o boundary, o `next build` falha.
- **Sessão:** o server renova a sessão a cada uso (cai depois de 1 dia parado, ou de 7 dias no total). Não há refresh token no web.
- **Usuário logado:** `useSessionUser()` (`src/lib/auth/session.ts`), com o GET `/auth/me` em cache (TanStack Query). O perfil de admin ali só decide o que mostrar; o server recusa (403) o que não é permitido.
- **Layout logado (`src/app/(app)`):** a `AppShell` carrega o usuário e monta a sidebar: o seletor de empresas, o menu, a seção "Administração" (Empresas e Usuários) só para administradores, o nome do usuário e o botão de sair.

## Empresa ativa

O usuário do RH trabalha numa empresa por vez (#25). Quem guarda a escolha é o server, num cookie httpOnly; veja [Empresa ativa e escopo por empresa](../server/README.md#empresa-ativa-e-escopo-por-empresa) no README do server. No web, tudo fica em `src/lib/active-company.ts`.

- **Seletor (`CompanySwitch`, no topo da sidebar):** logo e nome da empresa ativa e, com mais de uma, a lista para trocar (`PUT /me/active-company`). Com uma empresa só, mostra o nome, sem lista. Sem empresa disponível, não aparece; o início avisa o RH para procurar a TI.
- **Empresas do seletor:** `useMyCompanies()` (`GET /me/companies`), sob a chave da sessão (`['session', 'companies']`). Invalidar a sessão (ao mudar uma empresa ou os próprios vínculos) busca de novo, e o logout limpa. A lista fica fresca por 30s: voltando para a aba depois disso, busca de novo e acompanha a troca feita em outra aba (antes disso, quem corrige é o 409 das telas do RH). Também busca a cada 20 minutos, para a URL da logo (vale 1h) não expirar.
- **A troca:** cancela uma busca da lista que já estava em andamento, para ela não chegar depois com a empresa anterior. Se a troca falhar, a lista é buscada de novo (num 403 a empresa saiu da lista; sem resposta, a troca pode ter sido feita) e o aviso aparece no seletor.
- **Trocou de empresa** (aqui, em outra aba ou porque a ativa saiu da lista): o `useFollowActiveCompany`, na AppShell, apaga o cache das outras empresas e, numa página de um registro do RH (`/colaboradores/123`, e também `/colaboradores/novo`), volta para a listagem da seção. As páginas da administração (`/empresas`, `/usuarios`) não mudam.

### Telas do RH

Todo dado do RH pertence à empresa ativa. Nas telas do RH:

- **Página:** dentro do `CompanyScope` (`src/components/layout/company-scope.tsx`), como as da administração ficam dentro do `RequireAdmin`. Ele espera a empresa, mostra o aviso "procure a TI" quando o usuário não tem nenhuma e, ao trocar de empresa, monta a página do zero. Sem isso, uma página guardada pelo Next (`<Activity>`) voltaria com o estado da empresa anterior, como um formulário preenchido com um registro dela.
- **Consultas:** use `useCompanyQuery(chave, ({ companyId, signal }) => ...)`. A chave fica `['company', companyId, ...chave]`: trocar de empresa já busca os dados da nova, e os de uma empresa nunca aparecem na outra.
- **Chamadas:** passe a empresa no `apiFetch` (`activeCompanyId`), também nos envios (use `useActiveCompanyId()`). Ela vai no cabeçalho `X-Active-Company`: se o usuário trocou de empresa em outra aba, o server responde 409 em vez de gravar na empresa errada. Sem o `activeCompanyId`, o cabeçalho não vai e essa proteção se perde.
- **Empresa que deixou de valer:** 403 `ACTIVE_COMPANY_UNAVAILABLE` (desativada ou desvinculada) ou 409 `ACTIVE_COMPANY_CHANGED` (troca em outra aba), reconhecidos pelo `code` do `ApiError` (`isActiveCompanyError`).
  - Numa consulta, o `useCompanyQuery` busca de novo a empresa ativa e tenta mais uma vez, sem mostrar o erro nesse meio-tempo. Se a empresa mudou, a tela recarrega na nova; se continua a mesma, a nova tentativa já funciona. Se falhar de novo, a tela mostra o erro como qualquer outro.
  - Num envio, o erro aparece no formulário (nada foi gravado), e o `QueryClient` (`src/lib/query-client.ts`) busca de novo a empresa ativa.

## Formulários

- [React Hook Form](https://react-hook-form.com) com o `zodResolver` e os schemas do `@rh/contracts`: o web valida com as mesmas regras do server.
- As mensagens de validação em português ficam em `src/lib/validation.ts`, que configura o zod. Todo formulário importa esse módulo.
- Um erro do server aparece acima do formulário (`setError('root.server')`). Quando o erro é de um campo (ex.: e-mail já usado), use `setError('<campo>')`.
- **Aviso para a próxima página:** `setFlash(caminho, mensagem, tom)` (`src/lib/flash.ts`) deixa um aviso para a página daquele caminho, como "Empresa cadastrada" na lista depois de salvar. A página o lê com `usePageNotice(caminho)` (`src/lib/use-page-notice.ts`), e ele aparece uma vez.
- **Estado guardado pelo Next:** com o Cache Components, sair de uma página não a desmonta: o Next a esconde (`<Activity>`) e a mostra de novo com o estado de antes, nas 3 últimas rotas. Leia [Preserving UI state](../../node_modules/next/dist/docs/01-app/02-guides/preserving-ui-state.md) antes de guardar estado numa página. Nos formulários daqui:
  - depois de salvar, o formulário recomeça quando a página é escondida (`useLayoutEffect` com limpeza), para a próxima visita não abrir com o botão ocupado e os dados do envio anterior;
  - sair sem salvar mantém o rascunho;
  - avisos e diálogos das listas recomeçam a cada navegação nova (`bfcacheId`), mas não quando só a query string muda;
  - o que depende do DOM (como a URL local do preview da logo) é criado num ref ou efeito com limpeza, que roda de novo quando a página volta.

## Empresas

Telas só para administradores (`RequireAdmin`; o server também recusa com 403):

| Página           | O que faz                                                                                   |
| ---------------- | ------------------------------------------------------------------------------------------- |
| `/empresas`      | Lista com logo, nome, CNPJ formatado e status. Filtros por nome e status na URL, paginação. |
| `/empresas/nova` | Cadastro: nome, CNPJ e logo.                                                                |
| `/empresas/[id]` | Edição dos mesmos campos.                                                                   |

- **CNPJ (`src/lib/cnpj.ts`):** máscara enquanto se digita, numérica ou alfanumérica (`12.ABC.345/01DE-35`), e conferência dos dígitos verificadores com o mesmo cálculo do server.
- **Logo:** escolhida com preview e conferida no formulário (PNG, JPG ou WebP, até 2 MB). Vai numa segunda chamada (`PUT /companies/:id/logo`, multipart), depois de salvar nome e CNPJ. Se o cadastro deu certo e só a logo falhou, a tela segue para a edição com o aviso, para tentar a logo de novo sem cadastrar a empresa duas vezes. Na edição, trocar só a logo não regrava nome e CNPJ.
- **Ativar e desativar:** pela lista, com confirmação. Depois de qualquer mudança, `invalidateCompanies` (`src/lib/companies/queries.ts`) atualiza as listas de empresas, a de usuários (que mostra as empresas vinculadas) e a sessão.
- **Logo na tela:** a `logoUrl` é uma URL assinada que expira em 1h. As consultas de empresas ficam frescas por 10 minutos e buscam de novo depois disso.

## Testes

Os testes usam [Vitest](https://vitest.dev) e [Testing Library](https://testing-library.com/docs/react-testing-library/intro/). Comandos, a partir da raiz do monorepo:

| Comando                     | O que faz                                         |
| --------------------------- | ------------------------------------------------- |
| `npm test -w web`           | Roda todos os testes uma vez.                     |
| `npm run test:watch -w web` | Roda os testes a cada alteração.                  |
| `npm run test:cov -w web`   | Roda os testes e gera a cobertura em `coverage/`. |

- Crie o teste ao lado do arquivo testado, com o sufixo `.test.ts` ou `.test.tsx`.
- Importe `describe`, `it`, `expect` etc. de `vitest` (os globals não estão habilitados).
- O ambiente padrão é o `jsdom`. Para código de servidor, comece o arquivo com `// @vitest-environment node`.
- Componentes que usam TanStack Query: renderize com `renderWithClient` (`src/test/utils.tsx`). Para simular o usuário, use o `@testing-library/user-event`.
- Mocke as funções de `src/lib/api/*` com `vi.mock`, e o `next/navigation` quando o componente usa `useRouter`, `useSearchParams` ou `usePathname`.

**Limitação:** Server Components `async` não são suportados pelo Vitest. Eles devem ser cobertos por testes E2E (Playwright, em issue futura).
