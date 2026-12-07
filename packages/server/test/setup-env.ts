// Carregado pelo Jest (`setupFiles`) antes de cada arquivo de teste.
// Os testes não leem o `.env` local (ver `ignoreEnvFile` no AppModule):
// tudo que o `envSchema` exige precisa ser definido aqui.
import { testDatabaseUrl } from './test-database-url';

process.env.NODE_ENV = 'test';
// Sempre sobrescreve o DATABASE_URL: um valor já exportado no shell ou no CI
// (de dev ou de produção) nunca chega aos testes. Para usar outro servidor
// nos testes, defina TEST_DATABASE_URL. Os e2e trocam o banco por um criado
// só para a execução (test/e2e/setup-database.ts).
process.env.DATABASE_URL = testDatabaseUrl();
