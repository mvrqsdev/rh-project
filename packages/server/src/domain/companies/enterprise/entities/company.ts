import { AggregateRoot } from '../../../../core/entities/aggregate-root';
import { UniqueEntityID } from '../../../../core/entities/unique-entity-id';
import type { Optional } from '../../../../core/types/optional';
import type { Cnpj } from './value-objects/cnpj';

export interface CompanyProps {
  name: string;
  cnpj: Cnpj;
  /** Chave da logo no storage privado (`FileStorage`), ou `null` sem logo. */
  logoKey: string | null;
  /** Empresa não é excluída, só desativada: o histórico de admissões fica. */
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date | null;
}

// Empresa do grupo atendida pelo RH. Só administradores a mantêm (#20).
export class Company extends AggregateRoot<CompanyProps> {
  get name(): string {
    return this.props.name;
  }

  get cnpj(): Cnpj {
    return this.props.cnpj;
  }

  get logoKey(): string | null {
    return this.props.logoKey;
  }

  get isActive(): boolean {
    return this.props.isActive;
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }

  get updatedAt(): Date | null {
    return this.props.updatedAt;
  }

  rename(name: string): void {
    this.props.name = name.trim();
    this.touch();
  }

  changeCnpj(cnpj: Cnpj): void {
    this.props.cnpj = cnpj;
    this.touch();
  }

  /** Troca a chave da logo e devolve a anterior, para apagá-la do storage. */
  changeLogo(logoKey: string): string | null {
    const previous = this.props.logoKey;
    this.props.logoKey = logoKey;
    this.touch();
    return previous;
  }

  activate(): void {
    if (this.props.isActive) return;
    this.props.isActive = true;
    this.touch();
  }

  deactivate(): void {
    if (!this.props.isActive) return;
    this.props.isActive = false;
    this.touch();
  }

  private touch(): void {
    this.props.updatedAt = new Date();
  }

  static create(
    props: Optional<
      CompanyProps,
      'logoKey' | 'isActive' | 'createdAt' | 'updatedAt'
    >,
    id?: UniqueEntityID,
  ): Company {
    return new Company(
      {
        ...props,
        name: props.name.trim(),
        logoKey: props.logoKey ?? null,
        isActive: props.isActive ?? true,
        createdAt: props.createdAt ?? new Date(),
        updatedAt: props.updatedAt ?? null,
      },
      id,
    );
  }
}
