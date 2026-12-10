import type { FileStorage } from '../../src/domain/shared/application/storage/file-storage';

export interface InMemoryFile {
  body: Uint8Array;
  contentType: string;
}

// Substituto do S3FileStorage nos testes unitários dos services. Guarda os
// arquivos em memória (`files`, por chave) e se comporta como o S3: a URL
// assinada não confere se o arquivo existe, e remover uma chave inexistente
// não é erro.
export class InMemoryFileStorage implements FileStorage {
  readonly files = new Map<string, InMemoryFile>();

  upload(key: string, body: Uint8Array, contentType: string): Promise<void> {
    // Copia o conteúdo: alterar o buffer depois do upload não muda o arquivo.
    this.files.set(key, { body: Uint8Array.from(body), contentType });
    return Promise.resolve();
  }

  getSignedDownloadUrl(key: string, expiresInSeconds: number): Promise<string> {
    const url = new URL(`https://storage.test/${encodeURI(key)}`);
    url.searchParams.set('expiresIn', String(expiresInSeconds));
    return Promise.resolve(url.toString());
  }

  delete(key: string): Promise<void> {
    this.files.delete(key);
    return Promise.resolve();
  }
}
