import { WatchedList } from '../../../../core/entities/watched-list';
import type { UniqueEntityID } from '../../../../core/entities/unique-entity-id';

// Empresas que o usuário pode acessar (ids). O repositório grava só os
// vínculos adicionados e removidos desde que o usuário foi carregado.
export class UserCompanyList extends WatchedList<UniqueEntityID> {
  compareItems(a: UniqueEntityID, b: UniqueEntityID): boolean {
    return a.equals(b);
  }
}
