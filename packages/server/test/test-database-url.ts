// Servidor PostgreSQL dos testes: o do docker-compose da raiz, ou o do
// TEST_DATABASE_URL. `||` (e não `??`) para que um TEST_DATABASE_URL vazio
// (ex.: secret inexistente no CI) use o padrão.
export function testDatabaseUrl(): string {
  return (
    process.env.TEST_DATABASE_URL || 'postgresql://rh:rh@localhost:5432/rh'
  );
}

/** A mesma URL, apontando para outro banco do mesmo servidor. */
export function withDatabase(url: string, database: string): string {
  const parsed = new URL(url);
  parsed.pathname = `/${database}`;
  return parsed.toString();
}
