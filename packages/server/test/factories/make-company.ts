import type { UniqueEntityID } from '../../src/core/entities/unique-entity-id';
import {
  Company,
  type CompanyProps,
} from '../../src/domain/companies/enterprise/entities/company';
import { Cnpj } from '../../src/domain/companies/enterprise/entities/value-objects/cnpj';
import { makeCnpj } from './make-cnpj';

/** Uma empresa válida, com CNPJ aleatório; `override` troca o que o teste precisa. */
export function makeCompany(
  override: Partial<CompanyProps> = {},
  id?: UniqueEntityID,
): Company {
  return Company.create(
    {
      name: 'Acme Ltda',
      cnpj: Cnpj.fromTrusted(makeCnpj()),
      ...override,
    },
    id,
  );
}
