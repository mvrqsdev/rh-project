import { Injectable } from '@nestjs/common';
import { CompaniesRepository } from '../../../../domain/companies/application/repositories/companies-repository';
import type { Company } from '../../../../domain/companies/enterprise/entities/company';
import type { User } from '../../../../domain/users/enterprise/entities/user';

// As empresas dos usuários de uma resposta, numa consulta só (a listagem não
// faz uma consulta por usuário). Indexadas pelo id.
@Injectable()
export class UserCompanies {
  constructor(private readonly companiesRepository: CompaniesRepository) {}

  async for(users: readonly User[]): Promise<Map<string, Company>> {
    const ids = [
      ...new Set(
        users.flatMap((user) => user.companyIds.map((id) => id.toString())),
      ),
    ];
    if (ids.length === 0) {
      return new Map();
    }

    const companies = await this.companiesRepository.findManyByIds(ids);
    return new Map(
      companies.map((company) => [company.id.toString(), company]),
    );
  }
}
