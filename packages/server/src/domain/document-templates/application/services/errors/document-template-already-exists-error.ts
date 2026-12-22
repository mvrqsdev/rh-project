import { DomainError } from '../../../../../core/errors/domain-error';

// Outro template do mesmo escopo já tem esse nome (o controller responde 409).
export class DocumentTemplateAlreadyExistsError extends DomainError {
  constructor(name: string) {
    super(`Já existe um template com o nome "${name}".`);
  }
}
