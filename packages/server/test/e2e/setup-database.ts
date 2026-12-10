// `setupFiles` do projeto e2e, depois do setup-env.ts: aponta o DATABASE_URL
// para o banco que o globalSetup criou para esta execução.
const url = process.env.E2E_DATABASE_URL;

if (!url) {
  throw new Error(
    'E2E_DATABASE_URL não definido: o globalSetup dos e2e (test/e2e/global-setup.ts) não rodou.',
  );
}

process.env.DATABASE_URL = url;
