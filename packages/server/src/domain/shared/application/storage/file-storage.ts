// Armazenamento de arquivos privado (documentos dos colaboradores). Usado por
// mais de um contexto, por isso fica em `domain/shared`.
//
// Classe abstrata (e não interface) para o Nest injetar pela própria classe.
// Implementações: S3FileStorage (infra, AWS S3 ou Cloudflare R2) e
// InMemoryFileStorage (test/storage).
//
// Nenhum arquivo é público: a leitura é sempre por URL assinada de curta
// duração. O upload passa pelo server (arquivos pequenos, até 10 MB), que
// valida tipo e tamanho antes de chamar `upload`.
export abstract class FileStorage {
  /** Grava o arquivo na chave (ex.: `companies/{companyId}/...`). Sobrescreve se a chave já existir. */
  abstract upload(
    key: string,
    body: Uint8Array,
    contentType: string,
  ): Promise<void>;

  /**
   * URL de leitura temporária, válida por `expiresInSeconds` segundos
   * (máximo de 7 dias, limite do S3). Não confere se o arquivo existe: uma
   * chave inexistente gera uma URL que responde 404.
   */
  abstract getSignedDownloadUrl(
    key: string,
    expiresInSeconds: number,
  ): Promise<string>;

  /** Remove o arquivo. Remover uma chave que não existe não é erro. */
  abstract delete(key: string): Promise<void>;
}
