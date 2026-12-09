import { DomainError } from '../../../../../core/errors/domain-error';

// Logo com tipo ou tamanho fora do permitido (o controller responde 400).
export class InvalidLogoError extends DomainError {}
