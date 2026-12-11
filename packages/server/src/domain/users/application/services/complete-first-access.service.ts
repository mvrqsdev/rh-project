import { type Either, left, right } from '../../../../core/either';
import type { User } from '../../enterprise/entities/user';
import type { PasswordHasher } from '../cryptography/password-hasher';
import type { TokenGenerator } from '../cryptography/token-generator';
import type { UsersRepository } from '../repositories/users-repository';
import { InvalidFirstAccessTokenError } from './errors/invalid-first-access-token-error';

export interface CompleteFirstAccessRequest {
  token: string;
  /** Já conferida pelo DTO (tamanho mínimo e máximo). */
  password: string;
}

export type CompleteFirstAccessResponse = Either<
  InvalidFirstAccessTokenError,
  { user: User }
>;

// O usuário abre o link do e-mail e define a senha: o link é gasto e ele
// passa a `ACTIVE`. Não abre sessão: ele entra pelo login, como no reset.
//
// Dois envios do mesmo link ao mesmo tempo: o save do segundo esbarra no
// travamento otimista do repositório (`ConcurrentUpdateError`) e não grava.
export class CompleteFirstAccessService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly tokenGenerator: TokenGenerator,
    private readonly passwordHasher: PasswordHasher,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute({
    token,
    password,
  }: CompleteFirstAccessRequest): Promise<CompleteFirstAccessResponse> {
    if (!token) {
      return left(new InvalidFirstAccessTokenError());
    }

    const hash = this.tokenGenerator.hash(token);
    const user = await this.usersRepository.findByFirstAccessTokenHash(hash);
    if (!user?.canCompleteFirstAccess(hash, this.now())) {
      return left(new InvalidFirstAccessTokenError());
    }

    user.completeFirstAccess(await this.passwordHasher.hash(password));
    await this.usersRepository.save(user);

    return right({ user });
  }
}
