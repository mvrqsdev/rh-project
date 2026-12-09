import { z } from 'zod';

export const envSchema = z.object({
  PORT: z.coerce.number().optional().default(4000),
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .optional()
    .default('development'),
  // URL do PostgreSQL. O parâmetro `?schema=` escolhe o schema (padrão `public`).
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),

  // E-mail (@nestjs/mail) por SMTP: Mailpit em dev, e o SMTP do provedor em
  // produção (SES, Resend, Postmark... todos têm). `smtps://` usa TLS desde
  // a conexão (porta 465). Com `smtp://`, fora do localhost, o STARTTLS é
  // obrigatório. Usuário e senha vão na URL, com percent-encoding.
  SMTP_URL: z.url({ protocol: /^smtps?$/ }),
  // Remetente padrão: `RH <nao-responda@empresa.com.br>` ou só o endereço.
  MAIL_FROM: z
    .string()
    .regex(
      /^(?:[^<>]*<[^<>\s@]+@[^<>\s@]+>|[^<>\s@]+@[^<>\s@]+)$/,
      'Use "Nome <email@dominio>" ou "email@dominio"',
    ),
  // Relay do outbox neste processo (entrega os eventos, e com eles os
  // e-mails). `off` em instâncias que só atendem a API, se outra roda o
  // relay, e nos testes, que chamam `relay.runOnce()`.
  OUTBOX_RELAY: z.enum(['on', 'off']).optional().default('on'),

  // Endereço do web (`https://app.empresa.com.br`), só a origem, sem
  // caminho. É a única origem com CORS e cookie de sessão liberados, e a
  // base dos links enviados por e-mail (reset de senha).
  WEB_URL: z
    .url({ protocol: /^https?$/ })
    .refine((url) => ['', '/'].includes(new URL(url).pathname), {
      message: 'Use só a origem, sem caminho: https://app.empresa.com.br',
    })
    .transform((url) => new URL(url).origin),

  // Administrador inicial, criado por `npm run db:seed -w server`. Só o seed
  // exige: o server sobe sem elas.
  SEED_ADMIN_NAME: optionalString(z.string().min(1)),
  SEED_ADMIN_EMAIL: optionalString(z.email()),
  SEED_ADMIN_PASSWORD: optionalString(z.string().min(8)),
});

// Vazio conta como ausente, como no `.env.example` com a variável em branco.
function optionalString<T extends z.ZodType<string>>(schema: T) {
  return z.preprocess(
    (value) => (value === '' ? undefined : value),
    schema.optional(),
  );
}

export type Env = z.infer<typeof envSchema>;
