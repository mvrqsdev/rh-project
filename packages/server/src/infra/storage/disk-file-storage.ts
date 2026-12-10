import { Injectable } from '@nestjs/common';
import { StorageDisk } from '@nestjs/storage';
import { FileStorage } from '../../domain/shared/application/storage/file-storage';

// FileStorage sobre um disco do `@nestjs/storage`. Em produção e em dev, o
// disco é um S3Disk (ver FileStorageModule); o bucket é privado e a leitura é
// por URL assinada.
@Injectable()
export class DiskFileStorage implements FileStorage {
  constructor(private readonly disk: StorageDisk) {}

  async upload(
    key: string,
    body: Uint8Array,
    contentType: string,
  ): Promise<void> {
    await this.disk.put(key, body, {
      contentType,
      contentLength: body.byteLength,
    });
  }

  getSignedDownloadUrl(key: string, expiresInSeconds: number): Promise<string> {
    // O `@nestjs/storage` recebe a duração em milissegundos.
    return this.disk.signedUrl(key, { expiresIn: expiresInSeconds * 1000 });
  }

  delete(key: string): Promise<void> {
    return this.disk.delete(key);
  }
}
