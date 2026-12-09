import { type Either, left, right } from '../../../../core/either';
import { User } from '../../enterprise/entities/user';
import { PasswordHasher } from '../cryptography/password-hasher';
import { UsersRepository } from '../repositories/users-repository';
import { AdminEmailInUseError } from './errors/admin-email-in-use-error';

export interface CreateInitialAdminRequest {
  name: string;
  email: string;
  password: string;
}

export type CreateInitialAdminResponse = Either<
  AdminEmailInUseError,
  { user: User; created: boolean }
>;

// Seed do administrador inicial (`npm run db:seed`). Idempotente: se já
// existe um usuário com o e-mail, não muda nada, nem a senha (que o admin
// pode ter trocado depois do primeiro seed). Se o e-mail é de um usuário que
// não é admin, falha: ninguém é promovido sem decisão de alguém.
export class CreateInitialAdminService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async execute({
    name,
    email,
    password,
  }: CreateInitialAdminRequest): Promise<CreateInitialAdminResponse> {
    const existing = await this.usersRepository.findByEmail(
      User.normalizeEmail(email),
    );
    if (existing) {
      return existing.isAdmin
        ? right({ user: existing, created: false })
        : left(new AdminEmailInUseError(existing.email));
    }

    const user = User.create({
      name,
      email,
      passwordHash: await this.passwordHasher.hash(password),
      isAdmin: true,
    });
    await this.usersRepository.create(user);

    return right({ user, created: true });
  }
}
