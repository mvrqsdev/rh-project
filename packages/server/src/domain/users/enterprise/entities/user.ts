import { AggregateRoot } from '../../../../core/entities/aggregate-root';
import type { UniqueEntityID } from '../../../../core/entities/unique-entity-id';
import type { Optional } from '../../../../core/types/optional';

export interface UserProps {
  name: string;
  /** Normalizado (`User.normalizeEmail`): é assim que o login e o reset procuram. */
  email: string;
  /** Hash scrypt (`PasswordHasher`), ou `null` antes do primeiro acesso. */
  passwordHash: string | null;
  isAdmin: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date | null;
}

// Usuário do sistema (RH ou TI). O vínculo com empresas e o primeiro acesso
// entram com o gerenciamento de usuários (#23).
export class User extends AggregateRoot<UserProps> {
  get name(): string {
    return this.props.name;
  }

  get email(): string {
    return this.props.email;
  }

  get passwordHash(): string | null {
    return this.props.passwordHash;
  }

  get isAdmin(): boolean {
    return this.props.isAdmin;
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

  changePasswordHash(passwordHash: string): void {
    this.props.passwordHash = passwordHash;
    this.touch();
  }

  private touch(): void {
    this.props.updatedAt = new Date();
  }

  /**
   * Sem espaços nas pontas, minúsculo e em Unicode NFC: a mesma forma com que
   * o `@nestjs/authentication` procura o e-mail no reset de senha.
   */
  static normalizeEmail(email: string): string {
    return email.trim().toLowerCase().normalize('NFC');
  }

  static create(
    props: Optional<
      UserProps,
      'passwordHash' | 'isAdmin' | 'isActive' | 'createdAt' | 'updatedAt'
    >,
    id?: UniqueEntityID,
  ): User {
    return new User(
      {
        name: props.name.trim(),
        email: User.normalizeEmail(props.email),
        passwordHash: props.passwordHash ?? null,
        isAdmin: props.isAdmin ?? false,
        isActive: props.isActive ?? true,
        createdAt: props.createdAt ?? new Date(),
        updatedAt: props.updatedAt ?? null,
      },
      id,
    );
  }
}
