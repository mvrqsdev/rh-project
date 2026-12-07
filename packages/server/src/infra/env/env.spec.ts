import { envSchema } from './env';

const DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';

// Variáveis obrigatórias do storage.
const S3 = {
  S3_REGION: 'us-east-1',
  S3_BUCKET: 'rh-documents',
  S3_ACCESS_KEY_ID: 'key',
  S3_SECRET_ACCESS_KEY: 'secret',
};

// Tudo que é obrigatório: base dos testes que mudam uma variável só.
const REQUIRED = { DATABASE_URL, ...S3 };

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
    expect(() => envSchema.parse(S3)).toThrow();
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
