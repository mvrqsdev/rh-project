import { ResourceNotFoundError } from '../../../../core/errors/errors/resource-not-found-error';
import { makeCompany } from '../../../../../test/factories/make-company';
import { InMemoryCompaniesRepository } from '../../../../../test/repositories/in-memory-companies-repository';
import { InMemoryFileStorage } from '../../../../../test/storage/in-memory-file-storage';
import { InvalidLogoError } from './errors/invalid-logo-error';
import {
  MAX_LOGO_BYTES,
  UploadCompanyLogoService,
} from './upload-company-logo.service';

const PNG = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01,
]);
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
// "RIFF" + tamanho + "WEBP"
const WEBP = Uint8Array.from([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);

describe('UploadCompanyLogoService', () => {
  let repository: InMemoryCompaniesRepository;
  let storage: InMemoryFileStorage;
  let sut: UploadCompanyLogoService;

  beforeEach(() => {
    repository = new InMemoryCompaniesRepository();
    storage = new InMemoryFileStorage();
    sut = new UploadCompanyLogoService(repository, storage);
  });

  async function givenCompany() {
    const company = makeCompany();
    await repository.create(company);
    return company;
  }

  it.each([
    ['PNG', 'image/png', PNG, 'png'],
    ['JPG', 'image/jpeg', JPEG, 'jpg'],
    ['WebP', 'image/webp', WEBP, 'webp'],
  ])(
    'grava a logo %s no storage, numa chave da empresa',
    async (_, contentType, body, ext) => {
      const company = await givenCompany();

      const result = await sut.execute({
        companyId: company.id.toString(),
        contentType,
        body,
      });

      expect(result.isRight()).toBe(true);
      const key = (await repository.findById(company.id.toString()))!.logoKey!;
      expect(key).toMatch(
        new RegExp(
          `^companies/${company.id.toString()}/logo-[0-9a-f-]+\\.${ext}$`,
        ),
      );
      expect(storage.files.get(key)).toEqual({ body, contentType });
    },
  );

  it('ao trocar a logo, apaga a anterior do storage', async () => {
    const company = await givenCompany();
    const companyId = company.id.toString();
    await sut.execute({ companyId, contentType: 'image/png', body: PNG });
    const firstKey = (await repository.findById(companyId))!.logoKey!;

    await sut.execute({ companyId, contentType: 'image/jpeg', body: JPEG });

    const secondKey = (await repository.findById(companyId))!.logoKey!;
    expect(secondKey).not.toBe(firstKey);
    expect(storage.files.has(firstKey)).toBe(false);
    expect(storage.files.has(secondKey)).toBe(true);
  });

  it('só apaga a anterior depois de salvar a empresa com a nova', async () => {
    const company = await givenCompany();
    const companyId = company.id.toString();
    await sut.execute({ companyId, contentType: 'image/png', body: PNG });
    const firstKey = (await repository.findById(companyId))!.logoKey!;
    jest
      .spyOn(repository, 'save')
      .mockRejectedValueOnce(new Error('banco fora'));

    await expect(
      sut.execute({ companyId, contentType: 'image/png', body: PNG }),
    ).rejects.toThrow('banco fora');

    expect(storage.files.has(firstKey)).toBe(true);
  });

  it.each([
    ['tipo não aceito', 'image/gif', Uint8Array.from([0x47, 0x49, 0x46, 0x38])],
    ['conteúdo que não bate com o tipo', 'image/png', JPEG],
    ['PDF disfarçado', 'image/jpeg', Uint8Array.from([0x25, 0x50, 0x44, 0x46])],
    ['arquivo vazio', 'image/png', new Uint8Array()],
  ])('recusa %s', async (_, contentType, body) => {
    const company = await givenCompany();

    const result = await sut.execute({
      companyId: company.id.toString(),
      contentType,
      body,
    });

    expect(result.value).toBeInstanceOf(InvalidLogoError);
    expect(storage.files.size).toBe(0);
  });

  it('recusa arquivo com mais de 2 MB', async () => {
    const company = await givenCompany();
    const body = new Uint8Array(MAX_LOGO_BYTES + 1);
    body.set(PNG);

    const result = await sut.execute({
      companyId: company.id.toString(),
      contentType: 'image/png',
      body,
    });

    expect(result.value).toBeInstanceOf(InvalidLogoError);
  });

  it('aceita exatamente 2 MB', async () => {
    const company = await givenCompany();
    const body = new Uint8Array(MAX_LOGO_BYTES);
    body.set(PNG);

    const result = await sut.execute({
      companyId: company.id.toString(),
      contentType: 'image/png',
      body,
    });

    expect(result.isRight()).toBe(true);
  });

  it('responde não encontrada para um id desconhecido', async () => {
    const result = await sut.execute({
      companyId: 'x',
      contentType: 'image/png',
      body: PNG,
    });

    expect(result.value).toBeInstanceOf(ResourceNotFoundError);
  });

  it.each(['image/jpg', 'Image/JPEG; charset=binary', ' image/jpeg '])(
    'aceita o content-type "%s" para um JPG',
    async (contentType) => {
      const company = await givenCompany();

      const result = await sut.execute({
        companyId: company.id.toString(),
        contentType,
        body: JPEG,
      });

      expect(result.isRight()).toBe(true);
      const key = (await repository.findById(company.id.toString()))!.logoKey!;
      expect(storage.files.get(key)?.contentType).toBe('image/jpeg');
    },
  );

  it('explica que o arquivo está vazio', async () => {
    const company = await givenCompany();

    const result = await sut.execute({
      companyId: company.id.toString(),
      contentType: 'image/png',
      body: new Uint8Array(),
    });

    expect(result.value).toBeInstanceOf(InvalidLogoError);
    expect((result.value as InvalidLogoError).message).toBe(
      'O arquivo da logo está vazio.',
    );
  });

  it('se apagar a logo anterior falhar, a troca vale e a chave órfã é informada', async () => {
    const company = await givenCompany();
    const companyId = company.id.toString();
    await sut.execute({ companyId, contentType: 'image/png', body: PNG });
    const firstKey = (await repository.findById(companyId))!.logoKey!;
    jest.spyOn(storage, 'delete').mockRejectedValueOnce(new Error('S3 fora'));

    const result = await sut.execute({
      companyId,
      contentType: 'image/png',
      body: PNG,
    });

    expect(result.isRight()).toBe(true);
    expect(result.isRight() && result.value.orphanedLogoKey).toBe(firstKey);
    expect((await repository.findById(companyId))!.logoKey).not.toBe(firstKey);
  });

  it('sem falha ao apagar, não há chave órfã', async () => {
    const company = await givenCompany();
    const companyId = company.id.toString();
    await sut.execute({ companyId, contentType: 'image/png', body: PNG });

    const result = await sut.execute({
      companyId,
      contentType: 'image/png',
      body: PNG,
    });

    expect(result.isRight() && result.value.orphanedLogoKey).toBeNull();
  });
});
