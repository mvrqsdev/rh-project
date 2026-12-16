import { Module } from '@nestjs/common';
import { CompaniesRepository } from '../../../domain/companies/application/repositories/companies-repository';
import { CheckCompanyAccessService } from '../../../domain/users/application/services/check-company-access.service';
import { DatabaseModule } from '../../database/database.module';
import { CompanyScopeGuard } from './company-scope.guard';

// O escopo por empresa (`@CompanyScoped()`): importe este módulo no módulo
// dos controllers do RH.
@Module({
  imports: [DatabaseModule],
  providers: [
    {
      provide: CheckCompanyAccessService,
      inject: [CompaniesRepository],
      useFactory: (companies: CompaniesRepository) =>
        new CheckCompanyAccessService(companies),
    },
    CompanyScopeGuard,
  ],
  exports: [CheckCompanyAccessService, CompanyScopeGuard],
})
export class CompanyScopeModule {}
