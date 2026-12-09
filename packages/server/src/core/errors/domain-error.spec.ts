import { left, type Either } from '../either';
import { DomainError } from './domain-error';
import { NotAllowedError } from './errors/not-allowed-error';
import { ResourceNotFoundError } from './errors/resource-not-found-error';

describe('erros de domínio', () => {
  it('ResourceNotFoundError tem mensagem padrão e é um DomainError', () => {
    const error = new ResourceNotFoundError();

    expect(error).toBeInstanceOf(DomainError);
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('ResourceNotFoundError');
    expect(error.message).toBe('Recurso não encontrado.');
  });

  it('NotAllowedError tem mensagem padrão e aceita outra', () => {
    expect(new NotAllowedError().message).toBe('Ação não permitida.');
    expect(new NotAllowedError('Só administradores.').message).toBe(
      'Só administradores.',
    );
    expect(new NotAllowedError().name).toBe('NotAllowedError');
  });

  it('o service devolve o erro no left, sem lançar', () => {
    const find = (): Either<ResourceNotFoundError, string> =>
      left(new ResourceNotFoundError());

    const result = find();

    expect(result.isLeft()).toBe(true);
    expect(result.value).toBeInstanceOf(ResourceNotFoundError);
  });
});
