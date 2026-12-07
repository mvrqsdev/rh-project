// `globalTeardown` do projeto e2e: apaga o banco criado pelo globalSetup.
import { Client } from 'pg';
import { testDatabaseUrl, withDatabase } from '../test-database-url';

export default async function globalTeardown(): Promise<void> {
  const url = process.env.E2E_DATABASE_URL;
  if (!url) return;

  const database = new URL(url).pathname.slice(1);
  const admin = new Client({
    connectionString: withDatabase(testDatabaseUrl(), 'postgres'),
  });
  await admin.connect();
  try {
    // FORCE derruba conexões que ainda estejam abertas no banco de teste.
    await admin.query(`DROP DATABASE IF EXISTS "${database}" WITH (FORCE)`);
  } finally {
    await admin.end();
  }
}
