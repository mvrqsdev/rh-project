import { CurrentUser } from '@nestjs/authentication';
import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Put,
  Req,
  Res,
} from '@nestjs/common';
import type { MyCompaniesResponse } from '@rh/contracts';
import type { Request, Response } from 'express';
import type { Company } from '../../../../domain/companies/enterprise/entities/company';
import { GetActiveCompanyService } from '../../../../domain/users/application/services/get-active-company.service';
import { SwitchActiveCompanyService } from '../../../../domain/users/application/services/switch-active-company.service';
import type { User } from '../../../../domain/users/enterprise/entities/user';
import {
  readActiveCompanyCookie,
  writeActiveCompanyCookie,
} from '../../company-scope/active-company-cookie';
import { SwitchActiveCompanyDto } from '../../dtos/me/switch-active-company.dto';
import { CompanyLogoUrls } from '../../presenters/companies/company-logo-urls';

// O usuário logado e a empresa em que ele está trabalhando (#25). Veja
// "Empresa ativa e escopo por empresa" no README.
@Controller('/me')
export class MeController {
  constructor(
    private readonly getActiveCompany: GetActiveCompanyService,
    private readonly switchActiveCompany: SwitchActiveCompanyService,
    private readonly logoUrls: CompanyLogoUrls,
  ) {}

  /**
   * As empresas do seletor e a ativa. Se a selecionada neste navegador não
   * estiver mais disponível (ou faltar), resolve outra pela regra e grava o
   * cookie: é assim que o web sai de um 403 ACTIVE_COMPANY_UNAVAILABLE.
   */
  @Get('companies')
  async companies(
    @CurrentUser() user: User,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<MyCompaniesResponse> {
    const selected = readActiveCompanyCookie(request);
    const { companies, activeCompany } = (
      await this.getActiveCompany.execute({
        user,
        preferredCompanyId: selected,
      })
    ).value;

    const activeId = activeCompany?.id.toString() ?? null;
    if (activeId !== (selected ?? null)) {
      writeActiveCompanyCookie(response, activeId);
    }

    return this.present(companies, activeId);
  }

  /**
   * Troca a empresa ativa deste navegador. 403 para empresa não vinculada ou
   * desativada. A escolhida vira a última usada: o próximo login começa nela.
   */
  @Put('active-company')
  async switch(
    @CurrentUser() user: User,
    @Body() body: SwitchActiveCompanyDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<MyCompaniesResponse> {
    const result = await this.switchActiveCompany.execute({
      user,
      companyId: body.companyId,
    });
    if (result.isLeft()) {
      throw new ForbiddenException(result.value.message);
    }

    const { company, companies } = result.value;
    const activeId = company.id.toString();
    writeActiveCompanyCookie(response, activeId);

    return this.present(companies, activeId);
  }

  private async present(
    companies: Company[],
    activeCompanyId: string | null,
  ): Promise<MyCompaniesResponse> {
    return {
      companies: await Promise.all(
        companies.map(async (company) => ({
          id: company.id.toString(),
          name: company.name,
          logoUrl: await this.logoUrls.for(company),
        })),
      ),
      activeCompanyId,
    };
  }
}
