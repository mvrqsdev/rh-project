import { type Either, left, right } from '../../../../core/either';
import { UniqueEntityID } from '../../../../core/entities/unique-entity-id';
import type { CompaniesRepository } from '../../../companies/application/repositories/companies-repository';
import { InvalidUserCompaniesError } from './errors/invalid-user-companies-error';

/**
 * Confere as empresas pedidas para o usuário e devolve os ids, sem repetição.
 * As que ele ainda não tem precisam existir e estar ativas. As que ele já
 * tem ficam, mesmo que a empresa tenha sido desativada depois: editar o nome
 * do usuário não pode falhar por causa disso.
 */
export async function resolveUserCompanies(
  companiesRepository: CompaniesRepository,
  requested: readonly string[],
  current: readonly UniqueEntityID[] = [],
): Promise<Either<InvalidUserCompaniesError, UniqueEntityID[]>> {
  // UUID em maiúsculas é o mesmo id: o banco devolve em minúsculas.
  const ids = [...new Set(requested.map((id) => id.toLowerCase()))];
  const added = ids.filter(
    (id) => !current.some((existing) => existing.toString() === id),
  );

  if (added.length > 0) {
    const found = await companiesRepository.findManyByIds(added);
    const allActive = added.every((id) =>
      found.some((company) => company.id.toString() === id && company.isActive),
    );
    if (!allActive) {
      return left(new InvalidUserCompaniesError());
    }
  }

  return right(ids.map((id) => new UniqueEntityID(id)));
}
