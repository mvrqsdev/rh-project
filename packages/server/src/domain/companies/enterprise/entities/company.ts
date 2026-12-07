import { AggregateRoot } from '../../../../core/entities/aggregate-root';
import { UniqueEntityID } from '../../../../core/entities/unique-entity-id';
import type { Optional } from '../../../../core/types/optional';

export interface CompanyProps {
  name: string;
  /** Só dígitos. A validação do CNPJ entra com o cadastro de empresas (#20). */
  cnpj: string;
  createdAt: Date;
  updatedAt: Date | null;
}

// Empresa atendida pelo RH. Por enquanto, só o mínimo para o exemplo de
// repositório Prisma (#13); o cadastro de empresas (#20) traz as regras.
export class Company extends AggregateRoot<CompanyProps> {
  get name(): string {
    return this.props.name;
  }

  get cnpj(): string {
    return this.props.cnpj;
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }

  get updatedAt(): Date | null {
    return this.props.updatedAt;
  }

  rename(name: string): void {
    this.props.name = name;
    this.touch();
  }

  private touch(): void {
    this.props.updatedAt = new Date();
  }

  static create(
    props: Optional<CompanyProps, 'createdAt' | 'updatedAt'>,
    id?: UniqueEntityID,
  ): Company {
    return new Company(
      {
        ...props,
        createdAt: props.createdAt ?? new Date(),
        updatedAt: props.updatedAt ?? null,
      },
      id,
    );
  }
}
