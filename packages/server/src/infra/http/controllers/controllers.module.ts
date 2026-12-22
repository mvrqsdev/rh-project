import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { CompaniesRepository } from '../../../domain/companies/application/repositories/companies-repository';
import { ChangeCompanyStatusService } from '../../../domain/companies/application/services/change-company-status.service';
import { CreateCompanyService } from '../../../domain/companies/application/services/create-company.service';
import { EditCompanyService } from '../../../domain/companies/application/services/edit-company.service';
import { GetCompanyService } from '../../../domain/companies/application/services/get-company.service';
import { ListCompaniesService } from '../../../domain/companies/application/services/list-companies.service';
import { UploadCompanyLogoService } from '../../../domain/companies/application/services/upload-company-logo.service';
import { DocumentTemplatesRepository } from '../../../domain/document-templates/application/repositories/document-templates-repository';
import { CreateDocumentTemplateService } from '../../../domain/document-templates/application/services/create-document-template.service';
import { EditDocumentTemplateService } from '../../../domain/document-templates/application/services/edit-document-template.service';
import { DeleteDocumentTemplateService } from '../../../domain/document-templates/application/services/delete-document-template.service';
import { GetDocumentTemplateService } from '../../../domain/document-templates/application/services/get-document-template.service';
import { ListDocumentTemplatesService } from '../../../domain/document-templates/application/services/list-document-templates.service';
import { FileStorage } from '../../../domain/shared/application/storage/file-storage';
import { PasswordHasher } from '../../../domain/users/application/cryptography/password-hasher';
import { TokenGenerator } from '../../../domain/users/application/cryptography/token-generator';
import { UsersRepository } from '../../../domain/users/application/repositories/users-repository';
import { ChangeUserStatusService } from '../../../domain/users/application/services/change-user-status.service';
import { CompleteFirstAccessService } from '../../../domain/users/application/services/complete-first-access.service';
import { CreateUserService } from '../../../domain/users/application/services/create-user.service';
import { EditUserService } from '../../../domain/users/application/services/edit-user.service';
import { GetActiveCompanyService } from '../../../domain/users/application/services/get-active-company.service';
import { GetUserService } from '../../../domain/users/application/services/get-user.service';
import { ListUsersService } from '../../../domain/users/application/services/list-users.service';
import { ResendFirstAccessService } from '../../../domain/users/application/services/resend-first-access.service';
import { SwitchActiveCompanyService } from '../../../domain/users/application/services/switch-active-company.service';
import { UserSessions } from '../../../domain/users/application/sessions/user-sessions';
import { AuthModule } from '../../auth/auth.module';
import { DatabaseModule } from '../../database/database.module';
import { EnvModule } from '../../env/env.module';
import { FileStorageModule } from '../../storage/file-storage.module';
import { CompanyScopeModule } from '../company-scope/company-scope.module';
import { CompanyLogoUrls } from '../presenters/companies/company-logo-urls';
import { UserCompanies } from '../presenters/users/user-companies';
import { throttlingOptions } from '../throttling';
import { AuthController } from './auth/auth.controller';
import { CompaniesController } from './companies/companies.controller';
import { DocumentTemplatesController } from './document-templates/document-templates.controller';
import { GlobalDocumentTemplatesController } from './document-templates/global-document-templates.controller';
import { HealthController } from './health/health.controller';
import { MeController } from './me/me.controller';
import { UsersController } from './users/users.controller';

// Os services do domínio não conhecem o Nest: entram aqui por `useFactory`.
@Module({
  imports: [
    EnvModule,
    AuthModule,
    DatabaseModule,
    FileStorageModule,
    CompanyScopeModule,
    ThrottlerModule.forRoot(throttlingOptions),
  ],
  controllers: [
    HealthController,
    AuthController,
    CompaniesController,
    UsersController,
    MeController,
    GlobalDocumentTemplatesController,
    DocumentTemplatesController,
  ],
  providers: [
    CompanyLogoUrls,
    UserCompanies,
    {
      provide: CreateCompanyService,
      inject: [CompaniesRepository],
      useFactory: (companies: CompaniesRepository) =>
        new CreateCompanyService(companies),
    },
    {
      provide: EditCompanyService,
      inject: [CompaniesRepository],
      useFactory: (companies: CompaniesRepository) =>
        new EditCompanyService(companies),
    },
    {
      provide: ChangeCompanyStatusService,
      inject: [CompaniesRepository],
      useFactory: (companies: CompaniesRepository) =>
        new ChangeCompanyStatusService(companies),
    },
    {
      provide: GetCompanyService,
      inject: [CompaniesRepository],
      useFactory: (companies: CompaniesRepository) =>
        new GetCompanyService(companies),
    },
    {
      provide: ListCompaniesService,
      inject: [CompaniesRepository],
      useFactory: (companies: CompaniesRepository) =>
        new ListCompaniesService(companies),
    },
    {
      provide: UploadCompanyLogoService,
      inject: [CompaniesRepository, FileStorage],
      useFactory: (companies: CompaniesRepository, storage: FileStorage) =>
        new UploadCompanyLogoService(companies, storage),
    },
    {
      provide: CreateUserService,
      inject: [UsersRepository, CompaniesRepository, TokenGenerator],
      useFactory: (
        users: UsersRepository,
        companies: CompaniesRepository,
        tokens: TokenGenerator,
      ) => new CreateUserService(users, companies, tokens),
    },
    {
      provide: EditUserService,
      inject: [UsersRepository, CompaniesRepository, TokenGenerator],
      useFactory: (
        users: UsersRepository,
        companies: CompaniesRepository,
        tokens: TokenGenerator,
      ) => new EditUserService(users, companies, tokens),
    },
    {
      provide: ChangeUserStatusService,
      inject: [UsersRepository, UserSessions, TokenGenerator],
      useFactory: (
        users: UsersRepository,
        sessions: UserSessions,
        tokens: TokenGenerator,
      ) => new ChangeUserStatusService(users, sessions, tokens),
    },
    {
      provide: ResendFirstAccessService,
      inject: [UsersRepository, TokenGenerator],
      useFactory: (users: UsersRepository, tokens: TokenGenerator) =>
        new ResendFirstAccessService(users, tokens),
    },
    {
      provide: GetUserService,
      inject: [UsersRepository],
      useFactory: (users: UsersRepository) => new GetUserService(users),
    },
    {
      provide: ListUsersService,
      inject: [UsersRepository],
      useFactory: (users: UsersRepository) => new ListUsersService(users),
    },
    {
      provide: GetActiveCompanyService,
      inject: [CompaniesRepository],
      useFactory: (companies: CompaniesRepository) =>
        new GetActiveCompanyService(companies),
    },
    {
      provide: SwitchActiveCompanyService,
      inject: [UsersRepository, CompaniesRepository],
      useFactory: (users: UsersRepository, companies: CompaniesRepository) =>
        new SwitchActiveCompanyService(users, companies),
    },
    {
      provide: CompleteFirstAccessService,
      inject: [UsersRepository, TokenGenerator, PasswordHasher],
      useFactory: (
        users: UsersRepository,
        tokens: TokenGenerator,
        hasher: PasswordHasher,
      ) => new CompleteFirstAccessService(users, tokens, hasher),
    },
    {
      provide: CreateDocumentTemplateService,
      inject: [DocumentTemplatesRepository],
      useFactory: (templates: DocumentTemplatesRepository) =>
        new CreateDocumentTemplateService(templates),
    },
    {
      provide: EditDocumentTemplateService,
      inject: [DocumentTemplatesRepository],
      useFactory: (templates: DocumentTemplatesRepository) =>
        new EditDocumentTemplateService(templates),
    },
    {
      provide: DeleteDocumentTemplateService,
      inject: [DocumentTemplatesRepository],
      useFactory: (templates: DocumentTemplatesRepository) =>
        new DeleteDocumentTemplateService(templates),
    },
    {
      provide: GetDocumentTemplateService,
      inject: [DocumentTemplatesRepository],
      useFactory: (templates: DocumentTemplatesRepository) =>
        new GetDocumentTemplateService(templates),
    },
    {
      provide: ListDocumentTemplatesService,
      inject: [DocumentTemplatesRepository],
      useFactory: (templates: DocumentTemplatesRepository) =>
        new ListDocumentTemplatesService(templates),
    },
  ],
})
export class ControllersModule {}
