import { UniqueEntityID } from '../../../../core/entities/unique-entity-id';
import { makeUser } from '../../../../../test/factories/make-user';
import { InMemoryUsersRepository } from '../../../../../test/repositories/in-memory-users-repository';
import { ListUsersService, MAX_USERS_PER_PAGE } from './list-users.service';

describe('ListUsersService', () => {
  let users: InMemoryUsersRepository;
  let sut: ListUsersService;
  const companyId = new UniqueEntityID();

  beforeEach(async () => {
    users = new InMemoryUsersRepository();
    sut = new ListUsersService(users);

    const carla = makeUser({ name: 'Carla', email: 'carla@rh.com' });
    carla.changeCompanies([companyId]);
    await users.create(carla);
    await users.create(makeUser({ name: 'Ana', email: 'ana@ti.com' }));
    await users.create(
      makeUser({ name: 'Bruno', email: 'bruno@rh.com', status: 'INACTIVE' }),
    );
  });

  const names = (result: Awaited<ReturnType<ListUsersService['execute']>>) =>
    result.value.users.map((user) => user.name);

  it('lista em ordem de nome, paginado', async () => {
    const result = await sut.execute({ page: 2, perPage: 2 });

    expect(names(result)).toEqual(['Carla']);
    expect(result.value).toMatchObject({ total: 3, page: 2, perPage: 2 });
  });

  it('filtra por nome ou e-mail, status e empresa', async () => {
    expect(names(await sut.execute({ search: ' RH.com ' }))).toEqual([
      'Bruno',
      'Carla',
    ]);
    expect(names(await sut.execute({ search: 'ana' }))).toEqual(['Ana']);
    expect(names(await sut.execute({ status: 'INACTIVE' }))).toEqual(['Bruno']);
    expect(
      names(await sut.execute({ companyId: companyId.toString() })),
    ).toEqual(['Carla']);
  });

  it('corrige página e tamanho fora dos limites', async () => {
    const result = await sut.execute({ page: 0, perPage: 1000 });

    expect(result.value).toMatchObject({
      page: 1,
      perPage: MAX_USERS_PER_PAGE,
    });
  });
});
