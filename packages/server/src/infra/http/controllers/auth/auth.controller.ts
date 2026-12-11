import {
  CurrentUser,
  PasswordResetService,
  Public,
  SignInService,
} from '@nestjs/authentication';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { SkipThrottle, Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { SessionResponse } from '@rh/contracts';
import { AuthenticateUserService } from '../../../../domain/users/application/services/authenticate-user.service';
import { CompleteFirstAccessService } from '../../../../domain/users/application/services/complete-first-access.service';
import type { User } from '../../../../domain/users/enterprise/entities/user';
import { FirstAccessDto } from '../../dtos/auth/first-access.dto';
import { ForgotPasswordDto } from '../../dtos/auth/forgot-password.dto';
import { ResetPasswordDto } from '../../dtos/auth/reset-password.dto';
import { SignInDto } from '../../dtos/auth/sign-in.dto';
import { AuthUserPresenter } from '../../presenters/users/auth-user.presenter';
import { UserCompanies } from '../../presenters/users/user-companies';
import { FORGOT_PASSWORD_THROTTLE } from '../../throttling';

// Sessão do web: o cookie `__Host-sid` é gravado e apagado pelo
// `SignInService` do `@nestjs/authentication`. Veja "Autenticação" no README.
@Controller('/auth')
export class AuthController {
  constructor(
    private readonly authenticateUser: AuthenticateUserService,
    private readonly signInService: SignInService,
    private readonly passwordReset: PasswordResetService,
    private readonly completeFirstAccess: CompleteFirstAccessService,
    private readonly userCompanies: UserCompanies,
  ) {}

  private async present(user: User): Promise<SessionResponse> {
    return AuthUserPresenter.toHTTP(user, await this.userCompanies.for([user]));
  }

  /**
   * Confere e-mail e senha e abre a sessão. 401 com a mesma mensagem para
   * e-mail sem conta, senha errada e usuário inativo.
   */
  @Public()
  @UseGuards(ThrottlerGuard)
  @SkipThrottle({ email: true })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() body: SignInDto): Promise<SessionResponse> {
    const result = await this.authenticateUser.execute(body);
    if (result.isLeft()) {
      throw new UnauthorizedException(result.value.message);
    }

    const { user } = result.value;
    // Grava o cookie, apaga a sessão anterior deste navegador (session
    // fixation) e recusa um login vindo de outra origem (403).
    await this.signInService.signIn(user.id.toString(), { method: 'password' });

    return this.present(user);
  }

  /**
   * Encerra a sessão deste navegador e apaga o cookie. Pública: com a sessão
   * já expirada, o web ainda consegue limpar o cookie. Sempre 204.
   */
  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(): Promise<void> {
    await this.signInService.signOut();
  }

  @Get('me')
  me(@CurrentUser() user: User): Promise<SessionResponse> {
    return this.present(user);
  }

  /**
   * Sempre 202, na hora, exista o e-mail ou não: nem a resposta nem o tempo
   * dela revelam quem tem conta. O link sai pelo outbox, em segundo plano.
   * Limite por IP e por e-mail (3 por hora), exista a conta ou não.
   */
  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle(FORGOT_PASSWORD_THROTTLE)
  @Post('forgot-password')
  @HttpCode(HttpStatus.ACCEPTED)
  forgotPassword(@Body() body: ForgotPasswordDto): void {
    this.passwordReset.request(body.email);
  }

  /**
   * Troca a senha com o token do link: o link deixa de valer e todas as
   * sessões do usuário caem. O usuário entra de novo com a senha nova.
   */
  @Public()
  @UseGuards(ThrottlerGuard)
  @SkipThrottle({ email: true })
  @Post('reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  async resetPassword(@Body() body: ResetPasswordDto): Promise<void> {
    const result = await this.passwordReset.reset(body.token, body.password);
    if (!result) {
      throw new BadRequestException(
        'Link inválido ou expirado. Peça um novo em "Esqueci minha senha".',
      );
    }
  }

  /**
   * Primeiro acesso: define a senha com o token do link do e-mail de
   * cadastro. O link deixa de valer, o usuário passa a ativo e já entra: a
   * sessão abre como no login.
   */
  @Public()
  @UseGuards(ThrottlerGuard)
  @SkipThrottle({ email: true })
  @Post('first-access')
  @HttpCode(HttpStatus.OK)
  async firstAccess(@Body() body: FirstAccessDto): Promise<SessionResponse> {
    const result = await this.completeFirstAccess.execute(body);
    if (result.isLeft()) {
      throw new BadRequestException(result.value.message);
    }

    const { user } = result.value;
    await this.signInService.signIn(user.id.toString(), { method: 'password' });

    return this.present(user);
  }
}
