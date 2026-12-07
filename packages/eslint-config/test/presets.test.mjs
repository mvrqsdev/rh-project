// Smoke tests dos presets: cada preset precisa carregar sem erro e acusar
// exatamente as regras esperadas no seu fixture.
// Rodar: npm test -w @rh/eslint-config
import { ESLint } from 'eslint';
import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, it } from 'node:test';
import base from '../base.mjs';
import nest from '../nest.mjs';
import next from '../next.mjs';

const fixtures = path.join(import.meta.dirname, 'fixtures');

/**
 * Roda o ESLint com o preset (sem procurar eslint.config.mjs) e devolve,
 * por arquivo, a lista ordenada de regras acusadas.
 */
async function lint(preset, dir, files) {
  const cwd = path.join(fixtures, dir);
  const eslint = new ESLint({
    cwd,
    overrideConfigFile: true,
    overrideConfig: preset,
  });
  const results = await eslint.lintFiles(files);
  return Object.fromEntries(
    results.map((result) => {
      const fatal = result.messages.filter((m) => m.fatal || !m.ruleId);
      assert.deepEqual(fatal, [], `erro de parse em ${result.filePath}`);
      const rules = [...new Set(result.messages.map((m) => m.ruleId))].sort();
      const file = path.relative(cwd, result.filePath).split(path.sep);
      return [file.join('/'), rules];
    }),
  );
}

describe('preset base', () => {
  it('acusa no-explicit-any', async () => {
    assert.deepEqual(await lint(base, 'base', ['sample.ts']), {
      'sample.ts': ['@typescript-eslint/no-explicit-any'],
    });
  });
});

describe('preset nest', () => {
  const preset = nest({ tsconfigRootDir: path.join(fixtures, 'nest') });

  it('acusa no-floating-promises (regra com tipos)', async () => {
    assert.deepEqual(await lint(preset, 'nest', ['src/sample.ts']), {
      'src/sample.ts': ['@typescript-eslint/no-floating-promises'],
    });
  });

  // A regra lê os módulos de `src` antes do lint. Os módulos não entram na
  // lista de arquivos: se a regra só os conhecesse ao lintá-los (caso do glob
  // com "\" no Windows), o service registrado também seria acusado.
  it('injectable-should-be-provided acha o módulo sem lintar o arquivo dele', async () => {
    assert.deepEqual(
      await lint(preset, 'nest', [
        'src/providers/a.service.ts',
        'src/providers/orphan.service.ts',
      ]),
      {
        'src/providers/a.service.ts': [],
        'src/providers/orphan.service.ts': [
          '@darraghor/nestjs-typed/injectable-should-be-provided',
        ],
      },
    );
  });

  it('*.config.ts fica sem regras com tipos e não quebra', async () => {
    assert.deepEqual(await lint(preset, 'nest', ['sample.config.ts']), {
      'sample.config.ts': [],
    });
  });
});

describe('preset next', () => {
  it('acusa rules-of-hooks', async () => {
    assert.deepEqual(await lint(next, 'next', ['src/sample.tsx']), {
      'src/sample.tsx': ['react-hooks/rules-of-hooks'],
    });
  });
});
