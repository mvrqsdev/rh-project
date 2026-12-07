import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { FileStorage } from '../../../src/domain/shared/application/storage/file-storage';
import { AppModule } from '../../../src/infra/app.module';

// FileStorage real (S3Disk) contra o SeaweedFS do docker-compose: o mesmo
// caminho de AWS S3 e Cloudflare R2, que só mudam o endpoint e as credenciais.
describe('DiskFileStorage (e2e, S3)', () => {
  let app: INestApplication | undefined;
  let storage: FileStorage;
  // Chaves gravadas pelo teste, apagadas no afterEach.
  const keys: string[] = [];

  function newKey(name: string): string {
    const key = `e2e/${randomUUID()}/${name}`;
    keys.push(key);
    return key;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
    storage = app.get(FileStorage);
  });

  afterEach(async () => {
    await Promise.all(keys.splice(0).map((key) => storage.delete(key)));
  });

  afterAll(async () => {
    await app?.close();
  });

  it('grava o arquivo e o lê pela URL assinada, com o content type', async () => {
    // Sem extensão: o content type vem do upload, não do nome do arquivo.
    const key = newKey('rg');
    await storage.upload(key, Buffer.from('%PDF-1.7 rg'), 'application/pdf');

    const response = await fetch(await storage.getSignedDownloadUrl(key, 60));

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/pdf');
    expect(await response.text()).toBe('%PDF-1.7 rg');
  });

  it('o bucket é privado: sem assinatura, a leitura é negada', async () => {
    const key = newKey('cpf.png');
    await storage.upload(key, Buffer.from('png'), 'image/png');

    const signed = new URL(await storage.getSignedDownloadUrl(key, 60));
    const response = await fetch(`${signed.origin}${signed.pathname}`);

    expect(response.status).toBe(403);
  });

  it('a URL assinada expira no tempo configurado', async () => {
    const key = newKey('diploma.jpg');
    await storage.upload(key, Buffer.from('jpg'), 'image/jpeg');

    const url = await storage.getSignedDownloadUrl(key, 1);
    expect((await fetch(url)).status).toBe(200);

    await sleep(2500);

    expect((await fetch(url)).status).toBe(403);
  });

  it('remove o arquivo, e remover de novo não é erro', async () => {
    const key = newKey('comprovante.pdf');
    await storage.upload(key, Buffer.from('%PDF'), 'application/pdf');

    await storage.delete(key);
    await expect(storage.delete(key)).resolves.toBeUndefined();

    const response = await fetch(await storage.getSignedDownloadUrl(key, 60));
    expect(response.status).toBe(404);
  });
});
