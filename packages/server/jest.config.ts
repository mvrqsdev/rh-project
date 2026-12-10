import type { Config } from 'jest';
import { pathsToModuleNameMapper } from 'ts-jest';
import ts from 'typescript';

// Path aliases (e.g. the ones added by `nest g library`) live in tsconfig.json,
// so they are read from there instead of being duplicated here.
const { config: tsconfig } = ts.readConfigFile(
  './tsconfig.json',
  ts.sys.readFile,
);
const paths = tsconfig?.compilerOptions?.paths ?? {};

// Configuração comum aos projetos `unit` e `e2e`.
const shared = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: '.',
  transform: {
    '^.+\\.(t|j)s$': 'ts-jest',
  },
  moduleNameMapper: pathsToModuleNameMapper(paths, { prefix: '<rootDir>/' }),
  testEnvironment: 'node',
  setupFiles: ['<rootDir>/test/setup-env.ts'],
} satisfies Config;

// Unit e e2e ficam no mesmo arquivo como `projects`; escolha qual roda com
// `jest --selectProjects unit` ou `jest --selectProjects e2e`.
// Sem filtro, roda os dois (usado pelo `test:cov`).
const config: Config = {
  // Subir o AppModule no `beforeAll` dos e2e passa dos 5s padrão quando o
  // cache do ts-jest está frio (a primeira execução depois do `npm ci`, e todo
  // CI): todos os e2e falhavam por timeout do hook. Fica aqui, e não no
  // projeto `e2e`: o Jest só lê o `testTimeout` da configuração global.
  testTimeout: 30_000,
  projects: [
    {
      ...shared,
      displayName: 'unit',
      testRegex: 'src/.*\\.spec\\.ts$',
    },
    {
      ...shared,
      displayName: 'e2e',
      testRegex: 'test/.*\\.e2e-spec\\.ts$',
      // Banco próprio por execução: criado e migrado no globalSetup, apagado
      // no globalTeardown, e apontado no DATABASE_URL pelo setup-database.
      globalSetup: '<rootDir>/test/e2e/global-setup.ts',
      globalTeardown: '<rootDir>/test/e2e/global-teardown.ts',
      setupFiles: [
        ...shared.setupFiles,
        '<rootDir>/test/e2e/setup-database.ts',
      ],
    },
  ],
  collectCoverageFrom: [
    'src/**/*.(t|j)s',
    'libs/**/*.(t|j)s',
    'apps/**/*.(t|j)s',
    // Bootstrap do servidor: não é exercitado pelos testes.
    '!src/infra/main.ts',
    // Os próprios testes não entram na cobertura.
    '!**/*.spec.ts',
    '!**/*.e2e-spec.ts',
  ],
  coverageDirectory: './coverage',
};

export default config;
