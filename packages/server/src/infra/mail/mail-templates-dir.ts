import { join } from 'node:path';

// Templates em `templates/`, copiados para o `dist` pelo nest-cli.json
// (`assets`). `layout.pt-BR.html` envolve todo e-mail (`{{{ body }}}`).
//
// Fica fora do `email.module.ts` para os testes unitários poderem importar
// sem carregar o módulo: o `ConditionalModule.registerWhen` dele espera o
// ConfigModule por 5s e, sem ele, rejeita e derruba a suíte que demora mais
// que isso.
export const MAIL_TEMPLATES_DIR = join(__dirname, 'templates');
