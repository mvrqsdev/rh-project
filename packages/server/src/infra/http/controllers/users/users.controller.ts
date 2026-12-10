import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import type { UserListResponse, UserResponse } from '@rh/contracts';
import type { DomainError } from '../../../../core/errors/domain-error';
import { NotAllowedError } from '../../../../core/errors/errors/not-allowed-error';
import { ResourceNotFoundError } from '../../../../core/errors/errors/resource-not-found-error';
import { ChangeUserStatusService } from '../../../../domain/users/application/services/change-user-status.service';
import { CreateUserService } from '../../../../domain/users/application/services/create-user.service';
import { EditUserService } from '../../../../domain/users/application/services/edit-user.service';
import { FirstAccessNotPendingError } from '../../../../domain/users/application/services/errors/first-access-not-pending-error';
import { UserAlreadyExistsError } from '../../../../domain/users/application/services/errors/user-already-exists-error';
import { GetUserService } from '../../../../domain/users/application/services/get-user.service';
import { ListUsersService } from '../../../../domain/users/application/services/list-users.service';
import { ResendFirstAccessService } from '../../../../domain/users/application/services/resend-first-access.service';
import type { User } from '../../../../domain/users/enterprise/entities/user';
import { AdminOnly } from '../../../auth/admin.guard';
import { ChangeUserStatusDto } from '../../dtos/users/change-user-status.dto';
import { ListUsersQueryDto } from '../../dtos/users/list-users-query.dto';
import { UserDto } from '../../dtos/users/user.dto';
import { UserCompanies } from '../../presenters/users/user-companies';
import {
  toDomainUserStatus,
  UserPresenter,
} from '../../presenters/users/user.presenter';

// Gerenciamento de usuários, só para administradores (403 para os demais).
// Sem exclusão: um usuário é desativado. Erros do domínio viram 400 (dados
// inválidos, empresa inexistente ou inativa), 403 (o admin agindo sobre o
// próprio acesso), 404 (usuário não existe) ou 409 (e-mail já usado,
// primeiro acesso já feito, ou outra requisição alterou o usuário antes:
// `ConcurrentUpdateErrorFilter`).
@AdminOnly()
@Controller('/users')
export class UsersController {
  constructor(
    private readonly createUser: CreateUserService,
    private readonly editUser: EditUserService,
    private readonly changeUserStatus: ChangeUserStatusService,
    private readonly resendFirstAccess: ResendFirstAccessService,
    private readonly getUser: GetUserService,
    private readonly listUsers: ListUsersService,
    private readonly userCompanies: UserCompanies,
  ) {}

  /** Cadastra pendente e manda por e-mail o link de primeiro acesso. */
  @Post()
  async create(@Body() body: UserDto): Promise<UserResponse> {
    const result = await this.createUser.execute(body);
    if (result.isLeft()) {
      throw toHttpError(result.value);
    }

    return this.present(result.value.user);
  }

  @Get()
  async list(@Query() query: ListUsersQueryDto): Promise<UserListResponse> {
    const result = await this.listUsers.execute({
      page: query.page,
      perPage: query.perPage,
      search: query.search,
      status: query.status && toDomainUserStatus(query.status),
      companyId: query.companyId?.toLowerCase(),
    });
    const { users, total, page, perPage } = result.value;
    const companies = await this.userCompanies.for(users);

    return {
      users: users.map((user) => UserPresenter.toHTTP(user, companies)),
      total,
      page,
      perPage,
    };
  }

  @Get(':id')
  async get(@Param('id') userId: string): Promise<UserResponse> {
    const result = await this.getUser.execute({ userId });
    if (result.isLeft()) {
      throw toHttpError(result.value);
    }

    return this.present(result.value.user);
  }

  @Put(':id')
  async edit(
    @CurrentUser() actor: User,
    @Param('id') userId: string,
    @Body() body: UserDto,
  ): Promise<UserResponse> {
    const result = await this.editUser.execute({
      name: body.name,
      email: body.email,
      isAdmin: body.isAdmin,
      companyIds: body.companyIds,
      actorId: actor.id.toString(),
      userId,
    });
    if (result.isLeft()) {
      throw toHttpError(result.value);
    }

    return this.present(result.value.user);
  }

  /** Desativar encerra as sessões do usuário na hora. */
  @Patch(':id/status')
  async changeStatus(
    @CurrentUser() actor: User,
    @Param('id') userId: string,
    @Body() body: ChangeUserStatusDto,
  ): Promise<UserResponse> {
    const result = await this.changeUserStatus.execute({
      actorId: actor.id.toString(),
      userId,
      isActive: body.isActive,
    });
    if (result.isLeft()) {
      throw toHttpError(result.value);
    }

    return this.present(result.value.user);
  }

  /** Manda um link novo; o anterior deixa de valer. 204, sem corpo. */
  @Post(':id/resend-first-access')
  @HttpCode(HttpStatus.NO_CONTENT)
  async resend(@Param('id') userId: string): Promise<void> {
    const result = await this.resendFirstAccess.execute({ userId });
    if (result.isLeft()) {
      throw toHttpError(result.value);
    }
  }

  private async present(user: User): Promise<UserResponse> {
    return {
      user: UserPresenter.toHTTP(user, await this.userCompanies.for([user])),
    };
  }
}

function toHttpError(error: DomainError): Error {
  if (error instanceof ResourceNotFoundError) {
    return new NotFoundException(error.message);
  }
  if (error instanceof NotAllowedError) {
    return new ForbiddenException(error.message);
  }
  if (
    error instanceof UserAlreadyExistsError ||
    error instanceof FirstAccessNotPendingError
  ) {
    return new ConflictException(error.message);
  }
  return new BadRequestException(error.message);
}
