import base, { prettier } from '@rh/eslint-config/base';
import { defineConfig } from 'eslint/config';

export default defineConfig(
  base,
  // Regras específicas deste pacote entram aqui.
  prettier,
);
