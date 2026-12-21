import { makeCompany } from '../../../../../test/factories/make-company';
import { makeUser } from '../../../../../test/factories/make-user';
import { InMemoryCompaniesRepository } from '../../../../../test/repositories/in-memory-companies-repository';
import type { Company } from '../../../companies/enterprise/entities/company';
import { UserCompanyList } from '../../enterprise/entities/user-company-list';
import { GetActiveCompanyService } from './get-active-company.service';

describe('GetActiveCompanyService', () => {
  let companies: InMemoryCompaniesRepository;
  let sut: GetActiveCompanyService;
  let alfa: Company;
  let bravo: Company;
  let inativa: Company;

  beforeEach(async () => {
    companies = new InMemoryCompaniesRepository();
    sut = new GetActiveCompanyService(companies);
    alfa = makeCompany({ name: 'Alfa' });
    bravo = makeCompany({ name: 'Bravo' });
    inativa = makeCompany({ name: 'Aaa Inativa', isActive: false });
    for (const company of [bravo, alfa, inativa]) {
      await companies.create(company);
    }
  });

  function userWith(linked: Company[], last?: Company) {
    return makeUser({
      companies: new UserCompanyList(linked.map((company) => company.id)),
      lastCompanyId: last?.id ?? null,
    });
  }

  it('lista só as empresas vinculadas e ativas, em ordem de nome', async () => {
    const outra = makeCompany({ name: 'Outra' });
    await companies.create(outra);

    const result = await sut.execute({
      user: userWith([bravo, inativa, alfa]),
    });

    expect(result.value.companies).toEqual([alfa, bravo]);
  });

  it('a selecionada no navegador vem primeiro', async () => {
    const result = await sut.execute({
      user: userWith([alfa, bravo], alfa),
      preferredCompanyId: bravo.id.toString().toUpperCase(),
    });

    expect(result.value.activeCompany).toBe(bravo);
  });

  it('sem seleção, a última usada', async () => {
    const result = await sut.execute({ user: userWith([alfa, bravo], bravo) });

    expect(result.value.activeCompany).toBe(bravo);
  });

  it('selecionada indisponível: a última usada', async () => {
    const result = await sut.execute({
      user: userWith([alfa, bravo, inativa], bravo),
      preferredCompanyId: inativa.id.toString(),
    });

    expect(result.value.activeCompany).toBe(bravo);
  });

  it('última usada desativada ou desvinculada: a primeira disponível', async () => {
    const desvinculada = makeCompany({ name: 'Zeta' });
    await companies.create(desvinculada);

    const semLast = await sut.execute({
      user: userWith([bravo, alfa, inativa], inativa),
    });
    const desvinc = await sut.execute({
      user: userWith([bravo, alfa], desvinculada),
    });

    expect(semLast.value.activeCompany).toBe(alfa);
    expect(desvinc.value.activeCompany).toBe(alfa);
  });

  it('selecionada que não é vinculada não vale', async () => {
    const result = await sut.execute({
      user: userWith([alfa]),
      preferredCompanyId: bravo.id.toString(),
    });

    expect(result.value.activeCompany).toBe(alfa);
  });

  it('sem empresa disponível: nenhuma', async () => {
    const semVinculo = await sut.execute({ user: userWith([]) });
    const soInativa = await sut.execute({ user: userWith([inativa]) });

    expect(semVinculo.value).toEqual({ companies: [], activeCompany: null });
    expect(soInativa.value).toEqual({ companies: [], activeCompany: null });
  });
});
