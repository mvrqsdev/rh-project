import { Injectable } from '@nestjs/common';
import { FileStorage } from '../../../../domain/shared/application/storage/file-storage';
import type { Company } from '../../../../domain/companies/enterprise/entities/company';

/** Validade da URL da logo nas respostas. */
export const COMPANY_LOGO_URL_TTL_SECONDS = 60 * 60;

// O bucket é privado: a logo vai na resposta como URL assinada de leitura,
// que expira em 1h. Assinar é uma conta local (não chama o storage), então
// assinar a página inteira da listagem é barato.
@Injectable()
export class CompanyLogoUrls {
  constructor(private readonly fileStorage: FileStorage) {}

  async for(company: Company): Promise<string | null> {
    return company.logoKey
      ? this.fileStorage.getSignedDownloadUrl(
          company.logoKey,
          COMPANY_LOGO_URL_TTL_SECONDS,
        )
      : null;
  }
}
