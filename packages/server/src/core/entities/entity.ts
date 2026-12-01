import { UniqueEntityID } from './unique-entity-id';

// Entidade: tem identidade. Duas entidades são a mesma quando têm o mesmo id,
// mesmo que as propriedades sejam diferentes.
// As subclasses expõem um `static create(...)` e getters/métodos de domínio;
// o construtor é protegido para não criar entidades fora dessas regras.
export abstract class Entity<Props> {
  private readonly _id: UniqueEntityID;
  protected props: Props;

  protected constructor(props: Props, id?: UniqueEntityID) {
    this.props = props;
    this._id = id ?? new UniqueEntityID();
  }

  get id(): UniqueEntityID {
    return this._id;
  }

  equals(entity: Entity<unknown>): boolean {
    if (entity === this) return true;
    if (entity.constructor !== this.constructor) return false;
    return entity.id.equals(this._id);
  }
}
