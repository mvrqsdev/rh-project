import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseFilters,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { CompanyListResponse, CompanyResponse } from '@rh/contracts';
import { ResourceNotFoundError } from '../../../../core/errors/errors/resource-not-found-error';
import type { DomainError } from '../../../../core/errors/domain-error';
import { ChangeCompanyStatusService } from '../../../../domain/companies/application/services/change-company-status.service';
import { CreateCompanyService } from '../../../../domain/companies/application/services/create-company.service';
import { EditCompanyService } from '../../../../domain/companies/application/services/edit-company.service';
import { CompanyAlreadyExistsError } from '../../../../domain/companies/application/services/errors/company-already-exists-error';
import { GetCompanyService } from '../../../../domain/companies/application/services/get-company.service';
import { ListCompaniesService } from '../../../../domain/companies/application/services/list-companies.service';
import {
  MAX_LOGO_BYTES,
  UploadCompanyLogoService,
} from '../../../../domain/companies/application/services/upload-company-logo.service';
import type { Company } from '../../../../domain/companies/enterprise/entities/company';
import { AdminOnly } from '../../../auth/admin.guard';
import { ChangeCompanyStatusDto } from '../../dtos/companies/change-company-status.dto';
import { CompanyDto } from '../../dtos/companies/company.dto';
import { ListCompaniesQueryDto } from '../../dtos/companies/list-companies-query.dto';
import { LogoTooLargeFilter } from '../../filters/logo-too-large.filter';
import { CompanyLogoUrls } from '../../presenters/companies/company-logo-urls';
import { CompanyPresenter } from '../../presenters/companies/company.presenter';

// Cadastro de empresas, só para administradores (403 para os demais). Sem
// exclusão: uma empresa é desativada. Erros do domínio viram 400 (dados
// inválidos), 404 (empresa não existe) ou 409 (CNPJ já cadastrado, ou outra
// requisição alterou a empresa antes: `ConcurrentUpdateErrorFilter`).
@AdminOnly()
@Controller('/companies')
export class CompaniesController {
  private readonly logger = new Logger(CompaniesController.name);

  constructor(
    private readonly createCompany: CreateCompanyService,
    private readonly editCompany: EditCompanyService,
    private readonly changeCompanyStatus: ChangeCompanyStatusService,
    private readonly getCompany: GetCompanyService,
    private readonly listCompanies: ListCompaniesService,
    private readonly uploadCompanyLogo: UploadCompanyLogoService,
    private readonly logoUrls: CompanyLogoUrls,
  ) {}

  @Post()
  async create(@Body() body: CompanyDto): Promise<CompanyResponse> {
    const result = await this.createCompany.execute(body);
    if (result.isLeft()) {
      throw toHttpError(result.value);
    }

    return this.present(result.value.company);
  }

  @Get()
  async list(
    @Query() query: ListCompaniesQueryDto,
  ): Promise<CompanyListResponse> {
    const result = await this.listCompanies.execute({
      page: query.page,
      perPage: query.perPage,
      name: query.name,
      isActive: query.status && query.status === 'active',
    });
    const { companies, total, page, perPage } = result.value;

    return {
      companies: await Promise.all(
        companies.map(async (company) =>
          CompanyPresenter.toHTTP(company, await this.logoUrls.for(company)),
        ),
      ),
      total,
      page,
      perPage,
    };
  }

  @Get(':id')
  async get(@Param('id') companyId: string): Promise<CompanyResponse> {
    const result = await this.getCompany.execute({ companyId });
    if (result.isLeft()) {
      throw toHttpError(result.value);
    }

    return this.present(result.value.company);
  }

  @Put(':id')
  async edit(
    @Param('id') companyId: string,
    @Body() body: CompanyDto,
  ): Promise<CompanyResponse> {
    const result = await this.editCompany.execute({ companyId, ...body });
    if (result.isLeft()) {
      throw toHttpError(result.value);
    }

    return this.present(result.value.company);
  }

  @Patch(':id/status')
  async changeStatus(
    @Param('id') companyId: string,
    @Body() body: ChangeCompanyStatusDto,
  ): Promise<CompanyResponse> {
    const result = await this.changeCompanyStatus.execute({
      companyId,
      isActive: body.isActive,
    });
    if (result.isLeft()) {
      throw toHttpError(result.value);
    }

    return this.present(result.value.company);
  }

  /**
   * Multipart, com o arquivo no campo `logo`: PNG, JPG ou WebP, até 2 MB. O
   * arquivo fica em memória (o multer para de ler no limite), campos de texto
   * são recusados (400) e a logo anterior é apagada do storage.
   */
  @Put(':id/logo')
  @HttpCode(HttpStatus.OK)
  @UseFilters(LogoTooLargeFilter)
  @UseInterceptors(
    FileInterceptor('logo', {
      // Só o arquivo: nenhum campo de texto (o busboy guardaria até 1 MiB
      // de cada um em memória).
      limits: { fileSize: MAX_LOGO_BYTES, files: 1, fields: 0 },
    }),
  )
  async uploadLogo(
    @Param('id') companyId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
  ): Promise<CompanyResponse> {
    if (!file) {
      throw new BadRequestException('Envie a logo no campo "logo".');
    }

    const result = await this.uploadCompanyLogo.execute({
      companyId,
      contentType: file.mimetype,
      body: file.buffer,
    });
    if (result.isLeft()) {
      throw toHttpError(result.value);
    }

    const { company, orphanedLogoKey } = result.value;
    if (orphanedLogoKey) {
      this.logger.warn(
        `Logo anterior da empresa ${company.id.toString()} não foi apagada do storage: ${orphanedLogoKey}`,
      );
    }

    return this.present(company);
  }

  private async present(company: Company): Promise<CompanyResponse> {
    return {
      company: CompanyPresenter.toHTTP(
        company,
        await this.logoUrls.for(company),
      ),
    };
  }
}

/**
 * 404 para empresa que não existe, 409 para CNPJ já cadastrado e 400 para o
 * resto (CNPJ, nome ou logo inválidos).
 */
function toHttpError(error: DomainError): Error {
  if (error instanceof ResourceNotFoundError) {
    return new NotFoundException(error.message);
  }
  if (error instanceof CompanyAlreadyExistsError) {
    return new ConflictException(error.message);
  }
  return new BadRequestException(error.message);
}
