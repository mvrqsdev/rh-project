import { type Either, left, right } from '../../../../core/either';
import { NotAllowedError } from '../../../../core/errors/errors/not-allowed-error';
import { ResourceNotFoundError } from '../../../../core/errors/errors/resource-not-found-error';
import type { DocumentTemplate } from '../../enterprise/entities/document-template';
import type { DocumentTemplatesRepository } from '../repositories/document-templates-repository';

/**
 * Em qual escopo o service trabalha:
 * - `null`: os templates globais (rotas da TI, só administradores);
 * - o id da empresa ativa: os da empresa, mais os globais para leitura.
 */
export type DocumentTemplateScope = string | null;

/** O template com este id, se o escopo enxerga: global ou da empresa. */
export async function findInScope(
  repository: DocumentTemplatesRepository,
  companyId: DocumentTemplateScope,
  templateId: string,
): Promise<Either<ResourceNotFoundError, DocumentTemplate>> {
  const template =
    companyId === null
      ? await repository.findGlobalById(templateId)
      : await repository.findVisibleToCompany(companyId, templateId);

  return template
    ? right(template)
    : left(new ResourceNotFoundError('Template não encontrado.'));
}

/**
 * O template que o escopo pode alterar ou excluir. Na empresa, um global
 * aparece, mas é só leitura: `NotAllowedError` (403).
 */
export async function findEditableInScope(
  repository: DocumentTemplatesRepository,
  companyId: DocumentTemplateScope,
  templateId: string,
): Promise<Either<ResourceNotFoundError | NotAllowedError, DocumentTemplate>> {
  const found = await findInScope(repository, companyId, templateId);
  if (found.isLeft()) {
    return found;
  }
  if (companyId !== null && found.value.isGlobal) {
    return left(
      new NotAllowedError(
        'Templates globais são mantidos pela TI e não podem ser alterados aqui.',
      ),
    );
  }
  return found;
}
