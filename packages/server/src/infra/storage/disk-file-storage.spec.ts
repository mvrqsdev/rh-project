import { InMemoryDisk, S3Disk } from '@nestjs/storage';
import { DiskFileStorage } from './disk-file-storage';

describe('DiskFileStorage', () => {
  let disk: InMemoryDisk;
  let storage: DiskFileStorage;

  beforeEach(() => {
    disk = new InMemoryDisk();
    storage = new DiskFileStorage(disk);
  });

  it('grava o arquivo na chave, com o content type informado', async () => {
    const body = new TextEncoder().encode('%PDF-1.7');

    await storage.upload('companies/1/doc.pdf', body, 'application/pdf');

    expect(await disk.getText('companies/1/doc.pdf')).toBe('%PDF-1.7');
    expect((await disk.stat('companies/1/doc.pdf')).contentType).toBe(
      'application/pdf',
    );
  });

  it('sobrescreve o arquivo quando a chave já existe', async () => {
    await storage.upload('k', new TextEncoder().encode('v1'), 'text/plain');
    await storage.upload('k', new TextEncoder().encode('v2'), 'text/plain');

    expect(await disk.getText('k')).toBe('v2');
  });

  it('remove o arquivo, e remover uma chave inexistente não é erro', async () => {
    await storage.upload('k', new TextEncoder().encode('v'), 'text/plain');

    await storage.delete('k');
    await storage.delete('k');

    expect(disk.keys()).toEqual([]);
  });

  it('assina a URL de leitura com a validade em segundos', async () => {
    const s3 = new DiskFileStorage(
      new S3Disk({
        bucket: 'rh-documents',
        region: 'us-east-1',
        credentials: { accessKeyId: 'key', secretAccessKey: 'secret' },
      }),
    );

    const url = new URL(await s3.getSignedDownloadUrl('a/b.pdf', 300));

    expect(url.pathname).toBe('/a/b.pdf');
    expect(url.searchParams.get('X-Amz-Expires')).toBe('300');
    expect(url.searchParams.get('X-Amz-Signature')).toBeTruthy();
  });
});
