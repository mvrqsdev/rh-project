// `globalSetup` do projeto e2e: roda uma vez, antes dos testes.
// Cria um banco só para esta execução (rh_e2e_<uuid>) no servidor de testes e
// aplica as migrations nele. Assim os e2e nunca sujam o banco de dev, e duas
// execuções ao mesmo tempo não se atrapalham. O globalTeardown apaga o banco.
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { Client } from 'pg';
import { testDatabaseUrl, withDatabase } from '../test-database-url';
import { dropDatabase } from './global-teardown';

export default async function globalSetup(): Promise<void> {
  const serverUrl = testDatabaseUrl();
  const database = `rh_e2e_${randomUUID().replaceAll('-', '')}`;

  const admin = new Client({
    connectionString: withDatabase(serverUrl, 'postgres'),
  });
  await admin.connect();
  try {
    await admin.query(`CREATE DATABASE "${database}"`);
  } finally {
    await admin.end();
  }

  const url = withDatabase(serverUrl, database);
  try {
    execFileSync(
      process.execPath,
      [require.resolve('prisma/build/index.js'), 'migrate', 'deploy'],
      {
        cwd: join(__dirname, '..', '..'),
        env: { ...process.env, DATABASE_URL: url },
        stdio: 'pipe',
      },
    );
  } catch (error) {
    // O Jest não roda o globalTeardown quando o globalSetup falha: sem isto,
    // cada execução com a migration quebrada deixaria um banco para trás.
    await dropDatabase(serverUrl, database);
    throw error;
  }

  // Os workers do Jest herdam o process.env: test/e2e/setup-database.ts lê
  // daqui, e o globalTeardown usa para apagar o banco.
  process.env.E2E_DATABASE_URL = url;
}
