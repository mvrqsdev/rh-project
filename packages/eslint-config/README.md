# @rh/eslint-config

Presets de ESLint compartilhados pelos apps do monorepo.

| Preset                   | Usado por         | Base                                                |
| ------------------------ | ----------------- | --------------------------------------------------- |
| `@rh/eslint-config/base` | (base dos outros) | `@eslint/js` + `typescript-eslint` recommended      |
| `@rh/eslint-config/nest` | `packages/server` | `base` + regras com tipos + plugin `nestjs-typed`   |
| `@rh/eslint-config/next` | `packages/web`    | `eslint-config-next` (core-web-vitals + typescript) |

- **Como alterar ou adicionar uma regra, criar um preset novo e a estrutura do pacote:** veja o [`CLAUDE.md`](CLAUDE.md).
- **Todas as regras ativas e o valor em cada preset:** veja o [`ESLINT-RULES.md`](ESLINT-RULES.md).

## Testes

Os testes são smoke tests dos presets. Eles usam o runner nativo do Node (`node --test`) e a API `ESLint`, sem dependências extras.

```bash
npm test -w @rh/eslint-config
```

### O que eles garantem

Cada preset roda sobre um projeto mínimo em `test/fixtures/<preset>/`, e o teste compara a **lista exata** de regras acusadas. O teste falha se o preset não carregar, se der erro de parse ou se acusar regras diferentes das esperadas.

| Preset | Fixture                 | O que prova                                                                                    |
| ------ | ----------------------- | ---------------------------------------------------------------------------------------------- |
| `base` | `base/sample.ts`        | Acusa `@typescript-eslint/no-explicit-any`.                                                    |
| `nest` | `nest/src/sample.ts`    | Acusa `no-floating-promises`, então o type-checking (`projectService`) está ativo.             |
| `nest` | `nest/sample.config.ts` | Arquivos `*.config.ts` ficam sem regras com tipos, e o plugin `nestjs-typed` não quebra neles. |
| `next` | `next/src/sample.tsx`   | Acusa `react-hooks/rules-of-hooks`, então os plugins do `eslint-config-next` carregaram.       |

### Escrevendo testes

- **Ao mudar uma regra que um fixture usa**, atualize o fixture ou a lista esperada em `test/presets.test.mjs`.
- **Ao criar um preset novo** (ex.: `react-native`), crie a pasta `test/fixtures/<preset>/` com um arquivo que viole uma regra característica do preset, e adicione um `describe`:

  ```js
  describe('preset react-native', () => {
    it('acusa <regra>', async () => {
      assert.deepEqual(
        await lint(reactNative, 'react-native', ['src/sample.tsx']),
        {
          'src/sample.tsx': ['<regra>'],
        },
      );
    });
  });
  ```

- **Escolha regras que só funcionam se o preset estiver montado certo**, como fez o fixture do `nest`: uma regra que depende de type-checking prova mais do que uma regra que qualquer config acusaria.
- **Para conferir que o teste pega a quebra**, desligue a regra esperada no preset e rode de novo: o teste precisa falhar.
