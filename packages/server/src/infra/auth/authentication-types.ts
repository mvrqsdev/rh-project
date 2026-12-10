import type { User } from '../../domain/users/enterprise/entities/user';

// Tipa `@CurrentUser()` e `AuthenticationContext.user` como o `User` do
// domínio, que o `SessionAuth` devolve.
declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: User;
  }
}
