import type { S3DiskOptions } from '@nestjs/storage';
import type { Env } from '../env/env';

export type S3Env = Pick<
  Env,
  | 'S3_ENDPOINT'
  | 'S3_REGION'
  | 'S3_BUCKET'
  | 'S3_ACCESS_KEY_ID'
  | 'S3_SECRET_ACCESS_KEY'
>;

// Opções do disco S3 a partir do env. É o que permite o mesmo código funcionar
// com AWS S3, Cloudflare R2 e o SeaweedFS de dev só trocando o `.env`.
export function s3DiskOptions(env: S3Env): S3DiskOptions {
  return {
    bucket: env.S3_BUCKET,
    region: env.S3_REGION,
    // Credenciais sempre explícitas: o disco não lê as AWS_* do ambiente.
    credentials: {
      accessKeyId: env.S3_ACCESS_KEY_ID,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY,
    },
    // Sem endpoint, usa o da AWS na região (bucket no host). Com endpoint
    // próprio (R2, SeaweedFS), o bucket vai no path.
    ...(env.S3_ENDPOINT && {
      endpoint: env.S3_ENDPOINT,
      forcePathStyle: true,
    }),
  };
}
