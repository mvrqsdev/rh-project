import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import type {
  DocumentTemplateListResponse,
  DocumentTemplateResponse,
} from '@rh/contracts';
import { CreateDocumentTemplateService } from '../../../../domain/document-templates/application/services/create-document-template.service';
import { DeleteDocumentTemplateService } from '../../../../domain/document-templates/application/services/delete-document-template.service';
import { EditDocumentTemplateService } from '../../../../domain/document-templates/application/services/edit-document-template.service';
import { GetDocumentTemplateService } from '../../../../domain/document-templates/application/services/get-document-template.service';
import { ListDocumentTemplatesService } from '../../../../domain/document-templates/application/services/list-document-templates.service';
import {
  ActiveCompany,
  CompanyScoped,
} from '../../company-scope/company-scope.guard';
import { DocumentTemplateDto } from '../../dtos/document-templates/document-template.dto';
import { ListDocumentTemplatesQueryDto } from '../../dtos/document-templates/list-document-templates-query.dto';
import { DocumentTemplatePresenter } from '../../presenters/document-templates/document-template.presenter';
import { documentTemplateHttpError } from './document-template-http-error';

// Templates do RH na empresa ativa (#29). Lista e lê os globais e os da
// empresa; cria, altera e exclui só os da empresa (um global dá 403). Um
// template de outra empresa responde como inexistente (404). Erros:
// `documentTemplateHttpError`, e 409 para alteração simultânea
// (`ConcurrentUpdateErrorFilter`).
@CompanyScoped()
@Controller('/document-templates')
export class DocumentTemplatesController {
  constructor(
    private readonly createTemplate: CreateDocumentTemplateService,
    private readonly editTemplate: EditDocumentTemplateService,
    private readonly deleteTemplate: DeleteDocumentTemplateService,
    private readonly getTemplate: GetDocumentTemplateService,
    private readonly listTemplates: ListDocumentTemplatesService,
  ) {}

  @Post()
  async create(
    @ActiveCompany() companyId: string,
    @Body() body: DocumentTemplateDto,
  ): Promise<DocumentTemplateResponse> {
    const result = await this.createTemplate.execute({
      companyId: companyId,
      name: body.name,
      documents: body.documents,
    });
    if (result.isLeft()) {
      throw documentTemplateHttpError(result.value);
    }

    return {
      template: DocumentTemplatePresenter.toHTTP(result.value.template),
    };
  }

  @Get()
  async list(
    @ActiveCompany() companyId: string,
    @Query() query: ListDocumentTemplatesQueryDto,
  ): Promise<DocumentTemplateListResponse> {
    const result = await this.listTemplates.execute({
      companyId: companyId,
      page: query.page,
      perPage: query.perPage,
      name: query.name,
    });
    const { templates, total, page, perPage } = result.value;

    return {
      templates: templates.map((template) =>
        DocumentTemplatePresenter.toHTTP(template),
      ),
      total,
      page,
      perPage,
    };
  }

  @Get(':id')
  async get(
    @ActiveCompany() companyId: string,
    @Param('id') templateId: string,
  ): Promise<DocumentTemplateResponse> {
    const result = await this.getTemplate.execute({
      companyId: companyId,
      templateId,
    });
    if (result.isLeft()) {
      throw documentTemplateHttpError(result.value);
    }

    return {
      template: DocumentTemplatePresenter.toHTTP(result.value.template),
    };
  }

  @Put(':id')
  async edit(
    @ActiveCompany() companyId: string,
    @Param('id') templateId: string,
    @Body() body: DocumentTemplateDto,
  ): Promise<DocumentTemplateResponse> {
    const result = await this.editTemplate.execute({
      companyId: companyId,
      templateId,
      name: body.name,
      documents: body.documents,
    });
    if (result.isLeft()) {
      throw documentTemplateHttpError(result.value);
    }

    return {
      template: DocumentTemplatePresenter.toHTTP(result.value.template),
    };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(
    @ActiveCompany() companyId: string,
    @Param('id') templateId: string,
  ): Promise<void> {
    const result = await this.deleteTemplate.execute({
      companyId: companyId,
      templateId,
    });
    if (result.isLeft()) {
      throw documentTemplateHttpError(result.value);
    }
  }
}
