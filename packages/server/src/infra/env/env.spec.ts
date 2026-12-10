import { envSchema } from './env';

const DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
const MAIL = {
  SMTP_URL: 'smtp://localhost:1025',
  MAIL_FROM: 'RH <nao-responda@rh.local>',
};
// Variáveis obrigatórias do storage.
const S3 = {
  S3_REGION: 'us-east-1',
  S3_BUCKET: 'rh-documents',
  S3_ACCESS_KEY_ID: 'key',
  S3_SECRET_ACCESS_KEY: 'secret',
};
// Tudo que o schema exige, para os testes que mudam uma variável só.
const WEB_URL = 'http://localhost:3000';
const REQUIRED = { DATABASE_URL, WEB_URL, ...MAIL, ...S3 };

describe('envSchema', () => {
  it('aplica os defaults de PORT e NODE_ENV', () => {
    const env = envSchema.parse(REQUIRED);

    expect(env.PORT).toBe(4000);
    expect(env.NODE_ENV).toBe('development');
  });

  it('converte PORT de string para número', () => {
    const env = envSchema.parse({ ...REQUIRED, PORT: '3000' });

    expect(env.PORT).toBe(3000);
  });

  it('aceita os valores válidos de NODE_ENV', () => {
    for (const NODE_ENV of ['development', 'production', 'test'] as const) {
      expect(envSchema.parse({ ...REQUIRED, NODE_ENV }).NODE_ENV).toBe(
        NODE_ENV,
      );
    }
  });

  it('rejeita NODE_ENV fora do enum', () => {
    expect(() =>
      envSchema.parse({ ...REQUIRED, NODE_ENV: 'staging' }),
    ).toThrow();
  });

  it('rejeita PORT que não é número', () => {
    expect(() => envSchema.parse({ ...REQUIRED, PORT: 'abc' })).toThrow();
  });

  it('exige DATABASE_URL', () => {
    expect(() => envSchema.parse({ ...MAIL, WEB_URL, ...S3 })).toThrow();
  });

  it('rejeita DATABASE_URL que não é URL', () => {
    expect(() =>
      envSchema.parse({ ...REQUIRED, DATABASE_URL: 'não-é-url' }),
    ).toThrow();
  });

  it('aceita DATABASE_URL com postgresql:// ou postgres://', () => {
    for (const url of [
      'postgresql://rh:rh@localhost:5432/rh?schema=public',
      'postgres://rh:rh@db.exemplo.com:5432/rh',
    ]) {
      expect(
        envSchema.parse({ ...REQUIRED, DATABASE_URL: url }).DATABASE_URL,
      ).toBe(url);
    }
  });

  it('rejeita DATABASE_URL que não é do PostgreSQL', () => {
    for (const url of [
      'https://www.google.com',
      'mysql://rh:rh@localhost:3306/rh',
    ]) {
      expect(() =>
        envSchema.parse({ ...REQUIRED, DATABASE_URL: url }),
      ).toThrow();
    }
  });

  describe('e-mail', () => {
    it('aceita SMTP_URL com smtp:// ou smtps://', () => {
      for (const url of [
        'smtp://localhost:1025',
        'smtp://usuario:s%40nha@email-smtp.sa-east-1.amazonaws.com:587',
        'smtps://resend:re_123@smtp.resend.com:465',
      ]) {
        expect(envSchema.parse({ ...REQUIRED, SMTP_URL: url }).SMTP_URL).toBe(
          url,
        );
      }
    });

    it('rejeita SMTP_URL de outro protocolo ou sem protocolo', () => {
      for (const url of [
        'http://localhost:1025',
        'localhost:1025',
        'não-é-url',
      ]) {
        expect(() => envSchema.parse({ ...REQUIRED, SMTP_URL: url })).toThrow();
      }
    });

    it('aceita MAIL_FROM com nome ou só o endereço', () => {
      for (const from of [
        'RH <nao-responda@empresa.com.br>',
        'nao-responda@empresa.com.br',
      ]) {
        expect(
          envSchema.parse({ ...REQUIRED, MAIL_FROM: from }).MAIL_FROM,
        ).toBe(from);
      }
    });

    it('rejeita MAIL_FROM que não é um endereço', () => {
      for (const from of ['', 'RH', 'RH <sem-arroba>', 'a@b c@d']) {
        expect(() =>
          envSchema.parse({ ...REQUIRED, MAIL_FROM: from }),
        ).toThrow();
      }
    });

    it.each(['SMTP_URL', 'MAIL_FROM'] as const)('exige %s', (name) => {
      const env: Record<string, string> = { ...REQUIRED };
      delete env[name];

      expect(() => envSchema.parse(env)).toThrow();
    });
  });

  describe('outbox', () => {
    it('liga o relay por padrão', () => {
      expect(envSchema.parse(REQUIRED).OUTBOX_RELAY).toBe('on');
    });

    it('aceita on e off, e rejeita outros valores', () => {
      expect(
        envSchema.parse({ ...REQUIRED, OUTBOX_RELAY: 'off' }).OUTBOX_RELAY,
      ).toBe('off');
      expect(() =>
        envSchema.parse({ ...REQUIRED, OUTBOX_RELAY: 'false' }),
      ).toThrow();
    });
  });

  describe('web', () => {
    it('exige WEB_URL', () => {
      const env: Record<string, string> = { ...REQUIRED };
      delete env.WEB_URL;

      expect(() => envSchema.parse(env)).toThrow();
    });

    it('guarda só a origem do WEB_URL', () => {
      for (const [url, origin] of [
        ['http://localhost:3000', 'http://localhost:3000'],
        ['https://app.empresa.com.br/', 'https://app.empresa.com.br'],
        ['https://app.empresa.com.br:443', 'https://app.empresa.com.br'],
      ]) {
        expect(envSchema.parse({ ...REQUIRED, WEB_URL: url }).WEB_URL).toBe(
          origin,
        );
      }
    });

    it('rejeita WEB_URL com caminho ou de outro protocolo', () => {
      for (const url of [
        'https://app.empresa.com.br/rh',
        'ftp://app.empresa.com.br',
        'app.empresa.com.br',
      ]) {
        expect(() => envSchema.parse({ ...REQUIRED, WEB_URL: url })).toThrow();
      }
    });
  });

  describe('seed', () => {
    it('não exige as variáveis do seed, e vazio conta como ausente', () => {
      const env = envSchema.parse({
        ...REQUIRED,
        SEED_ADMIN_NAME: '',
        SEED_ADMIN_EMAIL: '',
        SEED_ADMIN_PASSWORD: '',
      });

      expect(env.SEED_ADMIN_NAME).toBeUndefined();
      expect(env.SEED_ADMIN_EMAIL).toBeUndefined();
      expect(env.SEED_ADMIN_PASSWORD).toBeUndefined();
    });

    it('rejeita e-mail inválido e senha com menos de 8 caracteres', () => {
      expect(() =>
        envSchema.parse({ ...REQUIRED, SEED_ADMIN_EMAIL: 'admin' }),
      ).toThrow();
      expect(() =>
        envSchema.parse({ ...REQUIRED, SEED_ADMIN_PASSWORD: '1234567' }),
      ).toThrow();
      expect(
        envSchema.parse({ ...REQUIRED, SEED_ADMIN_PASSWORD: '12345678' })
          .SEED_ADMIN_PASSWORD,
      ).toBe('12345678');
    });
  });

  describe('storage (S3)', () => {
    it('aceita a configuração da AWS, sem S3_ENDPOINT', () => {
      expect(envSchema.parse(REQUIRED).S3_ENDPOINT).toBeUndefined();
    });

    it('trata S3_ENDPOINT vazio como ausente', () => {
      expect(
        envSchema.parse({ ...REQUIRED, S3_ENDPOINT: '' }).S3_ENDPOINT,
      ).toBeUndefined();
    });

    it('aceita S3_ENDPOINT http ou https (SeaweedFS, R2)', () => {
      for (const url of [
        'http://localhost:8333',
        'https://abc123.r2.cloudflarestorage.com',
      ]) {
        expect(
          envSchema.parse({ ...REQUIRED, S3_ENDPOINT: url }).S3_ENDPOINT,
        ).toBe(url);
      }
    });

    it('rejeita S3_ENDPOINT que não é URL http(s)', () => {
      for (const url of ['localhost:8333', 'ftp://storage.exemplo.com']) {
        expect(() =>
          envSchema.parse({ ...REQUIRED, S3_ENDPOINT: url }),
        ).toThrow();
      }
    });

    it.each(Object.keys(S3))('exige %s', (key) => {
      expect(() =>
        envSchema.parse({ ...REQUIRED, [key]: undefined }),
      ).toThrow();
      expect(() => envSchema.parse({ ...REQUIRED, [key]: '' })).toThrow();
    });
  });
});
