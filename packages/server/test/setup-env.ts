// Carregado pelo Jest (`setupFiles`) antes de cada arquivo de teste.
// Os testes não leem o `.env` local (ver `ignoreEnvFile` no AppModule):
// tudo que o `envSchema` exige precisa ser definido aqui.
process.env.NODE_ENV = 'test';
// Sempre sobrescreve o DATABASE_URL: um valor já exportado no shell ou no CI
// (de dev ou de produção) nunca chega aos testes. Para usar outro banco nos
// testes, defina TEST_DATABASE_URL. `||` (e não `??`) para que um
// TEST_DATABASE_URL vazio (ex.: secret inexistente no CI) use o padrão.
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL || 'postgresql://test:test@localhost:5432/test';
