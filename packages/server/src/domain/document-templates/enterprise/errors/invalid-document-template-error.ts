import { DomainError } from '../../../../core/errors/domain-error';

// Template que quebra uma regra do agregado: nome vazio ou longo demais, sem
// documentos, chave repetida, quantidade de arquivos fora de 1 a 10... (o
// controller responde 400 com a mensagem).
export class InvalidDocumentTemplateError extends DomainError {}
