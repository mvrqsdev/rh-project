import { DomainError } from '../../../../../core/errors/domain-error';

// Vínculo com empresa que não existe ou está desativada (o controller
// responde 400).
export class InvalidUserCompaniesError extends DomainError {
  constructor() {
    super('Vincule o usuário só a empresas cadastradas e ativas.');
  }
}
