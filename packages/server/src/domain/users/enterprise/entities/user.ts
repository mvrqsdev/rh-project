import { AggregateRoot } from '../../../../core/entities/aggregate-root';
import type { UniqueEntityID } from '../../../../core/entities/unique-entity-id';
import type { Optional } from '../../../../core/types/optional';
import {
  FIRST_ACCESS_RESENT,
  type FirstAccessIssuedPayload,
  type FirstAccessResentEvent,
  USER_CREATED,
  type UserCreatedEvent,
} from '../events/first-access-issued';
import { UserCompanyList } from './user-company-list';

/**
 * - `PENDING_FIRST_ACCESS`: cadastrado, ainda sem senha (não entra).
 * - `ACTIVE`: entra no sistema.
 * - `INACTIVE`: desativado por um admin (não entra, não recebe links).
 */
export type UserStatus = 'PENDING_FIRST_ACCESS' | 'ACTIVE' | 'INACTIVE';

/** O link de primeiro acesso guardado no usuário: só o hash do token. */
export interface FirstAccessToken {
  hash: string;
  expiresAt: Date;
}

/** Um link recém-gerado: o token vai no evento (e no e-mail), o hash fica. */
export interface IssuedFirstAccessToken extends FirstAccessToken {
  token: string;
}

export interface UserProps {
  name: string;
  /** Normalizado (`User.normalizeEmail`): é assim que o login e o reset procuram. */
  email: string;
  /** Hash scrypt (`PasswordHasher`), ou `null` antes do primeiro acesso. */
  passwordHash: string | null;
  isAdmin: boolean;
  status: UserStatus;
  /** Link de primeiro acesso pendente, ou `null`. */
  firstAccessToken: FirstAccessToken | null;
  /** Empresas que o usuário pode acessar. */
  companies: UserCompanyList;
  /**
   * A última empresa escolhida no seletor, ou `null`. Pode ter sido
   * desvinculada ou desativada depois: quem usa confere.
   */
  lastCompanyId: UniqueEntityID | null;
  createdAt: Date;
  updatedAt: Date | null;
}

// Usuário do sistema (RH ou TI). Só administradores o mantêm (#23).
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

  get status(): UserStatus {
    return this.props.status;
  }

  /** Pode entrar: só o status `ACTIVE`. */
  get isActive(): boolean {
    return this.props.status === 'ACTIVE';
  }

  get firstAccessToken(): FirstAccessToken | null {
    return this.props.firstAccessToken;
  }

  /** A lista vigiada, para o repositório gravar só o que mudou. */
  get companies(): UserCompanyList {
    return this.props.companies;
  }

  get companyIds(): readonly UniqueEntityID[] {
    return this.props.companies.getItems();
  }

  /** Vinculado a esta empresa (id em qualquer caixa). */
  isLinkedTo(companyId: string): boolean {
    const id = companyId.toLowerCase();
    return this.companyIds.some((linked) => linked.toString() === id);
  }

  get lastCompanyId(): UniqueEntityID | null {
    return this.props.lastCompanyId;
  }

  /**
   * Lembra a empresa escolhida no seletor. É uma preferência, não um dado do
   * cadastro: não conta como alteração do usuário (`updatedAt`), e o
   * repositório a grava à parte (`saveLastCompany`).
   */
  rememberCompany(companyId: UniqueEntityID | null): void {
    this.props.lastCompanyId = companyId;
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

  /**
   * O link de primeiro acesso pendente foi para o endereço anterior: deixa de
   * valer. Quem ainda está pendente recebe outro (`resendFirstAccess`).
   */
  changeEmail(email: string): void {
    this.props.email = User.normalizeEmail(email);
    this.props.firstAccessToken = null;
    this.touch();
  }

  changeAdmin(isAdmin: boolean): void {
    this.props.isAdmin = isAdmin;
    this.touch();
  }

  /** Substitui as empresas; o repositório grava a diferença. */
  changeCompanies(companyIds: UniqueEntityID[]): void {
    this.props.companies.update(companyIds);
    this.touch();
  }

  changePasswordHash(passwordHash: string): void {
    this.props.passwordHash = passwordHash;
    this.touch();
  }

  /**
   * Volta a entrar no sistema. Quem nunca definiu a senha volta para o
   * primeiro acesso, sem link: o service manda um novo (`resendFirstAccess`).
   */
  activate(): void {
    if (this.props.status !== 'INACTIVE') return;
    this.props.status = this.props.passwordHash
      ? 'ACTIVE'
      : 'PENDING_FIRST_ACCESS';
    this.touch();
  }

  /**
   * Derruba também o link de primeiro acesso pendente: o convite pode ter
   * ido para a pessoa errada, e reativar não pode fazê-lo valer de novo.
   */
  deactivate(): void {
    if (this.props.status === 'INACTIVE') return;
    this.props.status = 'INACTIVE';
    this.props.firstAccessToken = null;
    this.touch();
  }

  /**
   * Troca o link de primeiro acesso (o anterior deixa de valer) e avisa o
   * usuário por e-mail (`FirstAccessResent`). Só para quem está pendente.
   */
  resendFirstAccess(issued: IssuedFirstAccessToken): void {
    this.assertPendingFirstAccess();
    this.props.firstAccessToken = {
      hash: issued.hash,
      expiresAt: issued.expiresAt,
    };
    this.touch();

    const event: FirstAccessResentEvent = {
      topic: FIRST_ACCESS_RESENT,
      payload: this.firstAccessPayload(issued),
    };
    this.addDomainEvent(event);
  }

  /** O link é deste usuário, ainda vale e ele está pendente. */
  canCompleteFirstAccess(tokenHash: string, now: Date): boolean {
    const pending = this.props.firstAccessToken;

    return (
      this.props.status === 'PENDING_FIRST_ACCESS' &&
      pending !== null &&
      pending.hash === tokenHash &&
      pending.expiresAt > now
    );
  }

  /** Grava a senha, gasta o link e libera a entrada. */
  completeFirstAccess(passwordHash: string): void {
    this.assertPendingFirstAccess();
    this.props.passwordHash = passwordHash;
    this.props.firstAccessToken = null;
    this.props.status = 'ACTIVE';
    this.touch();
  }

  private assertPendingFirstAccess(): void {
    if (this.props.status !== 'PENDING_FIRST_ACCESS') {
      // Os services conferem antes: chegar aqui é erro de programação.
      throw new Error(
        `Usuário ${this.id.toString()} não está pendente de primeiro acesso.`,
      );
    }
  }

  private firstAccessPayload(
    issued: IssuedFirstAccessToken,
  ): FirstAccessIssuedPayload {
    return {
      userId: this.id.toString(),
      email: this.props.email,
      token: issued.token,
      expiresAt: issued.expiresAt.toISOString(),
    };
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

  /**
   * Cadastro feito por um admin: nasce pendente, sem senha, com um link de
   * primeiro acesso, e grava o `UserCreated` (o e-mail com o link).
   */
  static invite(
    props: {
      name: string;
      email: string;
      isAdmin: boolean;
      companyIds: UniqueEntityID[];
    },
    issued: IssuedFirstAccessToken,
  ): User {
    const user = User.create({
      name: props.name,
      email: props.email,
      isAdmin: props.isAdmin,
      status: 'PENDING_FIRST_ACCESS',
      firstAccessToken: { hash: issued.hash, expiresAt: issued.expiresAt },
      companies: new UserCompanyList(props.companyIds),
    });

    const event: UserCreatedEvent = {
      topic: USER_CREATED,
      payload: user.firstAccessPayload(issued),
    };
    user.addDomainEvent(event);

    return user;
  }

  /**
   * Monta o usuário sem regras de cadastro (o repositório, o seed e os
   * testes). Sem `status`, quem tem senha nasce `ACTIVE` e quem não tem,
   * `PENDING_FIRST_ACCESS`.
   */
  static create(
    props: Optional<
      UserProps,
      | 'passwordHash'
      | 'isAdmin'
      | 'status'
      | 'firstAccessToken'
      | 'companies'
      | 'lastCompanyId'
      | 'createdAt'
      | 'updatedAt'
    >,
    id?: UniqueEntityID,
  ): User {
    const passwordHash = props.passwordHash ?? null;

    return new User(
      {
        name: props.name.trim(),
        email: User.normalizeEmail(props.email),
        passwordHash,
        isAdmin: props.isAdmin ?? false,
        status:
          props.status ?? (passwordHash ? 'ACTIVE' : 'PENDING_FIRST_ACCESS'),
        firstAccessToken: props.firstAccessToken ?? null,
        companies: props.companies ?? new UserCompanyList(),
        lastCompanyId: props.lastCompanyId ?? null,
        createdAt: props.createdAt ?? new Date(),
        updatedAt: props.updatedAt ?? null,
      },
      id,
    );
  }
}
