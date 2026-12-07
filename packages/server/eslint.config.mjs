import nest from '@rh/eslint-config/nest';
import { defineConfig, globalIgnores } from 'eslint/config';

export default defineConfig(
  nest({ tsconfigRootDir: import.meta.dirname }),
  // Regras específicas deste app entram aqui.
  // Prisma Client gerado (`npm run db:generate`): não é código nosso.
  globalIgnores(['src/infra/database/prisma/generated/**']),
);
