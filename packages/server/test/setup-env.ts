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

// E-mail dos testes: o Mailpit do docker-compose da raiz, ou o do
// TEST_SMTP_URL. Também sempre sobrescrito. A maioria dos testes troca o
// transporte pelo InMemoryMailTransport; só o e2e do Mailpit envia por SMTP.
process.env.SMTP_URL = process.env.TEST_SMTP_URL || 'smtp://localhost:1025';
process.env.MAIL_FROM = 'RH <nao-responda@rh.test>';
// Sem o loop do relay: os testes entregam as mensagens com `relay.runOnce()`.
process.env.OUTBOX_RELAY = 'off';

// Origem do web: CORS, cookie de sessão e links dos e-mails.
process.env.WEB_URL = 'http://localhost:3000';

// Storage dos testes: o SeaweedFS do docker-compose da raiz, ou o do
// TEST_S3_ENDPOINT. Também sempre sobrescrito. Os testes unitários não fazem
// request ao storage. Os e2e gravam no bucket `rh-test` (o SeaweedFS cria o
// bucket no primeiro upload), cada teste com chaves próprias, e apagam o que
// gravaram.
process.env.S3_ENDPOINT =
  process.env.TEST_S3_ENDPOINT || 'http://localhost:8333';
process.env.S3_REGION = 'us-east-1';
process.env.S3_BUCKET = 'rh-test';
process.env.S3_ACCESS_KEY_ID = 'rh';
process.env.S3_SECRET_ACCESS_KEY = 'rh-secret-dev';
