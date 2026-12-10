import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { CompaniesRepository } from '../../../domain/companies/application/repositories/companies-repository';
import { ChangeCompanyStatusService } from '../../../domain/companies/application/services/change-company-status.service';
import { CreateCompanyService } from '../../../domain/companies/application/services/create-company.service';
import { EditCompanyService } from '../../../domain/companies/application/services/edit-company.service';
import { GetCompanyService } from '../../../domain/companies/application/services/get-company.service';
import { ListCompaniesService } from '../../../domain/companies/application/services/list-companies.service';
import { UploadCompanyLogoService } from '../../../domain/companies/application/services/upload-company-logo.service';
import { FileStorage } from '../../../domain/shared/application/storage/file-storage';
import { AuthModule } from '../../auth/auth.module';
import { DatabaseModule } from '../../database/database.module';
import { EnvModule } from '../../env/env.module';
import { FileStorageModule } from '../../storage/file-storage.module';
import { CompanyLogoUrls } from '../presenters/companies/company-logo-urls';
import { throttlingOptions } from '../throttling';
import { AuthController } from './auth/auth.controller';
import { CompaniesController } from './companies/companies.controller';
import { HealthController } from './health/health.controller';

// Os services do domínio não conhecem o Nest: entram aqui por `useFactory`.
@Module({
  imports: [
    EnvModule,
    AuthModule,
    DatabaseModule,
    FileStorageModule,
    ThrottlerModule.forRoot(throttlingOptions),
  ],
  controllers: [HealthController, AuthController, CompaniesController],
  providers: [
    CompanyLogoUrls,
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
  ],
})
export class ControllersModule {}
