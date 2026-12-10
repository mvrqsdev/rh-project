import { S3Disk } from '@nestjs/storage';
import { s3DiskOptions, type S3Env } from './s3-disk-options';

const base: S3Env = {
  S3_ENDPOINT: undefined,
  S3_REGION: 'sa-east-1',
  S3_BUCKET: 'rh-documents',
  S3_ACCESS_KEY_ID: 'key',
  S3_SECRET_ACCESS_KEY: 'secret',
};

// A URL assinada é gerada sem request, então mostra para onde o disco aponta.
async function signedUrlFor(env: S3Env): Promise<URL> {
  const disk = new S3Disk(s3DiskOptions(env));
  return new URL(await disk.signedUrl('a/b.pdf', { expiresIn: '5m' }));
}

describe('s3DiskOptions', () => {
  it('usa as credenciais, a região e o bucket do env', () => {
    expect(s3DiskOptions(base)).toEqual({
      bucket: 'rh-documents',
      region: 'sa-east-1',
      credentials: { accessKeyId: 'key', secretAccessKey: 'secret' },
    });
  });

  it('AWS S3: sem S3_ENDPOINT, usa o endpoint regional com o bucket no host', async () => {
    const url = await signedUrlFor(base);

    expect(url.host).toBe('rh-documents.s3.sa-east-1.amazonaws.com');
    expect(url.pathname).toBe('/a/b.pdf');
  });

  it('Cloudflare R2: com S3_ENDPOINT, usa o endpoint com o bucket no path', async () => {
    const url = await signedUrlFor({
      ...base,
      S3_ENDPOINT: 'https://abc123.r2.cloudflarestorage.com',
      S3_REGION: 'auto',
    });

    expect(url.host).toBe('abc123.r2.cloudflarestorage.com');
    expect(url.pathname).toBe('/rh-documents/a/b.pdf');
    expect(url.searchParams.get('X-Amz-Credential')).toContain('/auto/s3/');
  });

  it('SeaweedFS (dev): endpoint http local com o bucket no path', async () => {
    const url = await signedUrlFor({
      ...base,
      S3_ENDPOINT: 'http://localhost:8333',
      S3_REGION: 'us-east-1',
    });

    expect(url.origin).toBe('http://localhost:8333');
    expect(url.pathname).toBe('/rh-documents/a/b.pdf');
  });
});
