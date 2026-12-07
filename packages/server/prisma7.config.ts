// Configuração do CLI do Prisma 7 (migrate, generate, studio).
// O Prisma 7 não lê o .env sozinho: o dotenv carrega o DATABASE_URL.
// O nome `prisma7.config.ts` é o que o `prisma init` da 7.x gera: o Prisma 8
// usa `prisma.config.ts` com outro formato.
import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    // `process.env` (e não `env()`), para o `prisma generate` rodar sem banco,
    // como no CI antes do lint.
    url: process.env.DATABASE_URL,
  },
});
