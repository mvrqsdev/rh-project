import { randomUUID } from 'node:crypto';
import { type Either, left, right } from '../../../../core/either';
import { ResourceNotFoundError } from '../../../../core/errors/errors/resource-not-found-error';
import type { FileStorage } from '../../../shared/application/storage/file-storage';
import type { Company } from '../../enterprise/entities/company';
import type { CompaniesRepository } from '../repositories/companies-repository';
import { InvalidLogoError } from './errors/invalid-logo-error';

export const MAX_LOGO_BYTES = 2 * 1024 * 1024;

// Tipos aceitos, conferidos pelo conteúdo (assinatura do arquivo), não só
// pelo `content-type` que o navegador mandou.
const LOGO_TYPES = [
  {
    contentType: 'image/png',
    extension: 'png',
    matches: (body: Uint8Array) =>
      startsWith(body, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  },
  {
    contentType: 'image/jpeg',
    extension: 'jpg',
    matches: (body: Uint8Array) => startsWith(body, [0xff, 0xd8, 0xff]),
  },
  {
    contentType: 'image/webp',
    extension: 'webp',
    // "RIFF" + 4 bytes de tamanho + "WEBP".
    matches: (body: Uint8Array) =>
      startsWith(body, [0x52, 0x49, 0x46, 0x46]) &&
      startsWith(body.subarray(8), [0x57, 0x45, 0x42, 0x50]),
  },
] as const;

/** Os `content-type` aceitos: `image/png`, `image/jpeg` e `image/webp`. */
export const LOGO_CONTENT_TYPES: readonly string[] = LOGO_TYPES.map(
  (type) => type.contentType,
);

export interface UploadCompanyLogoRequest {
  companyId: string;
  contentType: string;
  body: Uint8Array;
}

export type UploadCompanyLogoResponse = Either<
  ResourceNotFoundError | InvalidLogoError,
  {
    company: Company;
    /**
     * Chave da logo anterior que não pôde ser apagada do storage (a nova já
     * está gravada). O controller registra no log; o arquivo fica órfão.
     */
    orphanedLogoKey: string | null;
  }
>;

// Grava a logo (PNG, JPG ou WebP, até 2 MB) e apaga a anterior do storage.
//
// A logo nova vai para uma chave nova, e a anterior só é apagada depois que
// a empresa foi salva com a chave nova: uma falha no meio deixa no máximo um
// arquivo órfão no storage, nunca uma empresa apontando para logo nenhuma.
// O repositório recusa o save se outra requisição alterou a empresa desde a
// leitura (`ConcurrentUpdateError`): a logo nova fica órfã, e a anterior,
// que a empresa ainda usa, não é apagada.
export class UploadCompanyLogoService {
  constructor(
    private readonly companiesRepository: CompaniesRepository,
    private readonly fileStorage: FileStorage,
  ) {}

  async execute({
    companyId,
    contentType,
    body,
  }: UploadCompanyLogoRequest): Promise<UploadCompanyLogoResponse> {
    const company = await this.companiesRepository.findById(companyId);
    if (!company) {
      return left(new ResourceNotFoundError('Empresa não encontrada.'));
    }

    if (body.byteLength === 0) {
      return left(new InvalidLogoError('O arquivo da logo está vazio.'));
    }
    if (body.byteLength > MAX_LOGO_BYTES) {
      return left(new InvalidLogoError('A logo deve ter até 2 MB.'));
    }
    const mediaType = normalizeMediaType(contentType);
    const type = LOGO_TYPES.find(
      (candidate) =>
        candidate.contentType === mediaType && candidate.matches(body),
    );
    if (!type) {
      return left(
        new InvalidLogoError('A logo deve ser uma imagem PNG, JPG ou WebP.'),
      );
    }

    const key = `companies/${company.id.toString()}/logo-${randomUUID()}.${type.extension}`;
    await this.fileStorage.upload(key, body, type.contentType);

    const previousKey = company.changeLogo(key);
    await this.companiesRepository.save(company);

    // A logo nova já está salva: falhar ao apagar a anterior não desfaz isso.
    let orphanedLogoKey: string | null = null;
    if (previousKey) {
      try {
        await this.fileStorage.delete(previousKey);
      } catch {
        orphanedLogoKey = previousKey;
      }
    }

    return right({ company, orphanedLogoKey });
  }
}

/** `Image/JPG; charset=binary` → `image/jpeg`. */
function normalizeMediaType(contentType: string): string {
  const mediaType = contentType.split(';')[0].trim().toLowerCase();
  return mediaType === 'image/jpg' ? 'image/jpeg' : mediaType;
}

function startsWith(body: Uint8Array, signature: readonly number[]): boolean {
  return (
    body.byteLength >= signature.length &&
    signature.every((byte, index) => body[index] === byte)
  );
}
