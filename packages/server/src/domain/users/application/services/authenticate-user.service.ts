import { type Either, left, right } from '../../../../core/either';
import { ConcurrentUpdateError } from '../../../../core/errors/errors/concurrent-update-error';
import type { User } from '../../enterprise/entities/user';
import { PasswordHasher } from '../cryptography/password-hasher';
import { UsersRepository } from '../repositories/users-repository';
import { InvalidCredentialsError } from './errors/invalid-credentials-error';

export interface AuthenticateUserRequest {
  email: string;
  password: string;
}

export type AuthenticateUserResponse = Either<
  InvalidCredentialsError,
  { user: User }
>;

// Confere e-mail e senha. Quem abre a sessão é o controller, com o
// `SignInService` do `@nestjs/authentication`, depois de um `right`.
export class AuthenticateUserService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async execute({
    email,
    password,
  }: AuthenticateUserRequest): Promise<AuthenticateUserResponse> {
    const user = await this.usersRepository.findByEmail(email);

    // Sempre compara, mesmo sem usuário: o tempo de resposta não revela
    // quais e-mails têm conta.
    const passwordMatches = await this.passwordHasher.verify(
      password,
      user?.passwordHash,
    );

    if (!user || !passwordMatches || !user.isActive) {
      return left(new InvalidCredentialsError());
    }

    // Hash de parâmetros antigos: troca enquanto tem a senha em mãos.
    if (
      user.passwordHash &&
      this.passwordHasher.needsRehash(user.passwordHash)
    ) {
      user.changePasswordHash(await this.passwordHasher.hash(password));
      try {
        await this.usersRepository.save(user);
      } catch (error) {
        // Outra requisição alterou o usuário (outro login fazendo o mesmo
        // rehash, uma edição do admin): a senha confere, então o login vale.
        // O rehash fica para o próximo login.
        if (!(error instanceof ConcurrentUpdateError)) {
          throw error;
        }
      }
    }

    return right({ user });
  }
}
