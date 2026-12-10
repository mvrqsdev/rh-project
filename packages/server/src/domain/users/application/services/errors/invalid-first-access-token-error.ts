import { DomainError } from '../../../../../core/errors/domain-error';

// Link de primeiro acesso desconhecido, já usado, substituído por um reenvio
// ou vencido. A mensagem é a mesma em todos os casos: não revela qual foi.
export class InvalidFirstAccessTokenError extends DomainError {
  constructor() {
    super(
      'Link inválido ou expirado. Peça a um administrador que reenvie o primeiro acesso.',
    );
  }
}
