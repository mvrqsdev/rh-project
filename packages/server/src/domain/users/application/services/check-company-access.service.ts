import { type Either, left, right } from '../../../../core/either';
import { NotAllowedError } from '../../../../core/errors/errors/not-allowed-error';
import type { CompaniesRepository } from '../../../companies/application/repositories/companies-repository';
import type { Company } from '../../../companies/enterprise/entities/company';
import type { User } from '../../enterprise/entities/user';

export interface CheckCompanyAccessRequest {
  user: User;
  companyId: string;
}

export type CheckCompanyAccessResponse = Either<
  NotAllowedError,
  { company: Company }
>;

// Confere, a cada requisição do RH, se o usuário ainda pode trabalhar na
// empresa ativa: vinculado a ela e ela ativa. O usuário vem lido do banco na
// mesma requisição, então desvincular ou desativar a empresa corta o acesso
// na hora.
export class CheckCompanyAccessService {
  constructor(private readonly companiesRepository: CompaniesRepository) {}

  async execute({
    user,
    companyId,
  }: CheckCompanyAccessRequest): Promise<CheckCompanyAccessResponse> {
    // Confere o vínculo antes de ir ao banco: um id qualquer (ou que nem é
    // UUID) não chega à consulta.
    if (!user.isLinkedTo(companyId)) {
      return left(
        new NotAllowedError('Você não tem acesso à empresa selecionada.'),
      );
    }

    const company = await this.companiesRepository.findById(
      companyId.toLowerCase(),
    );
    if (!company?.isActive) {
      return left(new NotAllowedError('A empresa selecionada foi desativada.'));
    }

    return right({ company });
  }
}
