import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ConcurrentUpdateError } from '../../../src/core/errors/errors/concurrent-update-error';
import { CompaniesRepository } from '../../../src/domain/companies/application/repositories/companies-repository';
import type { Company } from '../../../src/domain/companies/enterprise/entities/company';
import { DocumentTemplatesRepository } from '../../../src/domain/document-templates/application/repositories/document-templates-repository';
import { DocumentTemplateAlreadyExistsError } from '../../../src/domain/document-templates/application/services/errors/document-template-already-exists-error';
import type {
  DocumentTemplate,
  DocumentTemplateDocumentInput,
} from '../../../src/domain/document-templates/enterprise/entities/document-template';
import { AppModule } from '../../../src/infra/app.module';
import { PrismaService } from '../../../src/infra/database/prisma/prisma.service';
import { makeCompany } from '../../factories/make-company';
import { makeDocumentTemplate } from '../../factories/make-document-template';

describe('PrismaDocumentTemplatesRepository (e2e)', () => {
  let app: INestApplication | undefined;
  let repository: DocumentTemplatesRepository;
  let prisma: PrismaService;
  let acme: Company;
  let other: Company;
  // Os arquivos e2e dividem o banco, e os globais aparecem para todos:
  // nomes com um sufixo próprio.
  const suffix = randomUUID().slice(0, 8);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();

    repository = moduleRef.get(DocumentTemplatesRepository);
    prisma = moduleRef.get(PrismaService);
    const companies = moduleRef.get(CompaniesRepository);
    acme = makeCompany({ name: `Acme ${suffix}` });
    other = makeCompany({ name: `Outra ${suffix}` });
    await companies.create(acme);
    await companies.create(other);
  });

  afterAll(async () => {
    await app?.close();
  });

  function unique(name: string): string {
    return `${name} ${randomUUID().slice(0, 8)}`;
  }

  async function given(
    override: Parameters<typeof makeDocumentTemplate>[0] = {},
  ): Promise<DocumentTemplate> {
    const template = makeDocumentTemplate({
      ...override,
      name: override.name ?? unique('Básica'),
    });
    await repository.create(template);
    return template;
  }

  /** As linhas dos documentos no banco, em ordem. */
  async function rows(template: DocumentTemplate) {
    return prisma.documentTemplateItem.findMany({
      where: { templateId: template.id.toString() },
      orderBy: { position: 'asc' },
      select: {
        id: true,
        position: true,
        label: true,
        key: true,
        instruction: true,
        maxFiles: true,
      },
    });
  }

  function keep(template: DocumentTemplate): DocumentTemplateDocumentInput[] {
    return template.documents.map((item) => ({
      id: item.id.toString(),
      label: item.label,
      key: item.key.value,
      instruction: item.instruction,
      maxFiles: item.maxFiles,
    }));
  }

  it('cria o template com os documentos e o lê de volta, em ordem', async () => {
    const template = await given({
      companyId: acme.id,
      documents: [
        { label: 'RG', key: 'rg', instruction: 'Frente e verso.', maxFiles: 2 },
        { label: 'CPF', key: 'cpf' },
      ],
    });

    const found = await repository.findVisibleToCompany(
      acme.id.toString(),
      template.id.toString(),
    );

    expect(found?.name).toBe(template.name);
    expect(found?.belongsTo(acme.id.toString())).toBe(true);
    expect(
      found?.documents.map((item) => ({
        id: item.id.toString(),
        label: item.label,
        key: item.key.value,
        instruction: item.instruction,
        maxFiles: item.maxFiles,
        position: item.position,
      })),
    ).toEqual(
      template.documents.map((item) => ({
        id: item.id.toString(),
        label: item.label,
        key: item.key.value,
        instruction: item.instruction,
        maxFiles: item.maxFiles,
        position: item.position,
      })),
    );
  });

  describe('escopo', () => {
    it('a empresa vê os globais e os dela, nunca os de outra', async () => {
      const global = await given();
      const own = await given({ companyId: acme.id });
      const alien = await given({ companyId: other.id });
      const acmeId = acme.id.toString();

      expect(
        await repository.findVisibleToCompany(acmeId, global.id.toString()),
      ).not.toBeNull();
      expect(
        await repository.findVisibleToCompany(acmeId, own.id.toString()),
      ).not.toBeNull();
      expect(
        await repository.findVisibleToCompany(acmeId, alien.id.toString()),
      ).toBeNull();
    });

    it('findGlobalById só encontra global', async () => {
      const global = await given();
      const own = await given({ companyId: acme.id });

      expect(
        await repository.findGlobalById(global.id.toString()),
      ).not.toBeNull();
      expect(await repository.findGlobalById(own.id.toString())).toBeNull();
    });

    it('ids que não são UUID respondem null', async () => {
      expect(await repository.findGlobalById('1')).toBeNull();
      expect(
        await repository.findVisibleToCompany(acme.id.toString(), 'x'),
      ).toBeNull();
      expect(
        await repository.findVisibleToCompany('x', randomUUID()),
      ).toBeNull();
      expect(await repository.findByName('x', 'Básica')).toBeNull();
      expect(
        await repository.findManyVisibleToCompany('x', { page: 1, perPage: 5 }),
      ).toEqual({ items: [], total: 0 });
    });

    it('findByName procura no escopo, pelo nome normalizado', async () => {
      const name = unique('Médica');
      const global = await given({ name });
      const own = await given({ companyId: acme.id, name });

      expect(
        (await repository.findByName(null, ` ${name.toUpperCase()} `))?.id,
      ).toEqual(global.id);
      expect(
        (await repository.findByName(acme.id.toString(), name))?.id,
      ).toEqual(own.id);
      expect(await repository.findByName(other.id.toString(), name)).toBeNull();
    });

    it('lista globais e da empresa juntos, pelo nome, com filtro e página', async () => {
      const tag = randomUUID().slice(0, 8);
      await given({ name: `Bravo ${tag}` });
      await given({ companyId: acme.id, name: `alfa ${tag}` });
      await given({ companyId: acme.id, name: `Árvore ${tag}` });
      await given({ companyId: other.id, name: `Alheia ${tag}` });
      await given({ name: `Outro nome` + randomUUID() });

      const all = await repository.findManyVisibleToCompany(
        acme.id.toString(),
        { page: 1, perPage: 10, name: tag },
      );
      const second = await repository.findManyVisibleToCompany(
        acme.id.toString(),
        { page: 2, perPage: 2, name: tag },
      );
      const globals = await repository.findManyGlobal({
        page: 1,
        perPage: 10,
        name: tag.toUpperCase(),
      });

      // Collation pt-BR: maiúsculas e acentos não mudam a ordem.
      expect(all.items.map((item) => item.name)).toEqual([
        `alfa ${tag}`,
        `Árvore ${tag}`,
        `Bravo ${tag}`,
      ]);
      expect(all.total).toBe(3);
      expect(second.items.map((item) => item.name)).toEqual([`Bravo ${tag}`]);
      expect(globals.items.map((item) => item.name)).toEqual([`Bravo ${tag}`]);
    });

    it('busca o nome literalmente: % e _ não são curingas', async () => {
      const tag = randomUUID().slice(0, 8);
      await given({ companyId: acme.id, name: `100% ${tag}` });
      await given({ companyId: acme.id, name: `1000 ${tag}` });

      const result = await repository.findManyVisibleToCompany(
        acme.id.toString(),
        { page: 1, perPage: 10, name: `0% ${tag}` },
      );

      expect(result.items.map((item) => item.name)).toEqual([`100% ${tag}`]);
    });
  });

  describe('nome único no escopo', () => {
    it('entre os globais, sem diferenciar maiúsculas', async () => {
      const name = unique('Básica');
      await given({ name });

      await expect(
        repository.create(makeDocumentTemplate({ name: name.toUpperCase() })),
      ).rejects.toBeInstanceOf(DocumentTemplateAlreadyExistsError);
    });

    it('entre os da mesma empresa, também no save', async () => {
      const name = unique('Médica');
      await given({ companyId: acme.id, name });
      const renamed = await given({ companyId: acme.id });

      await expect(
        repository.create(makeDocumentTemplate({ companyId: acme.id, name })),
      ).rejects.toBeInstanceOf(DocumentTemplateAlreadyExistsError);

      renamed.edit({ name, documents: keep(renamed) });
      await expect(repository.save(renamed)).rejects.toBeInstanceOf(
        DocumentTemplateAlreadyExistsError,
      );
    });

    it('o mesmo nome pode existir em escopos diferentes', async () => {
      const name = unique('Admissão');

      await given({ name });
      await given({ companyId: acme.id, name });
      await given({ companyId: other.id, name });
    });
  });

  describe('documentos (só a diferença)', () => {
    it('altera, remove, adiciona e reordena', async () => {
      const template = await given({
        companyId: acme.id,
        documents: [
          { label: 'RG', key: 'rg' },
          { label: 'CPF', key: 'cpf' },
          { label: 'CNH', key: 'cnh' },
        ],
      });
      const [rg, cpf] = template.documents;

      template.edit({
        name: template.name,
        documents: [
          {
            id: cpf.id.toString(),
            label: 'CPF',
            key: 'cpf',
            instruction: 'Pode ser o da CNH.',
          },
          { label: 'Comprovante', key: 'comprovante', maxFiles: 3 },
          { id: rg.id.toString(), label: 'RG (frente e verso)', key: 'rg' },
        ],
      });
      const newId = template.documents[1].id.toString();
      await repository.save(template);

      expect(await rows(template)).toEqual([
        {
          id: cpf.id.toString(),
          position: 0,
          label: 'CPF',
          key: 'cpf',
          instruction: 'Pode ser o da CNH.',
          maxFiles: 1,
        },
        {
          id: newId,
          position: 1,
          label: 'Comprovante',
          key: 'comprovante',
          instruction: null,
          maxFiles: 3,
        },
        {
          id: rg.id.toString(),
          position: 2,
          label: 'RG (frente e verso)',
          key: 'rg',
          instruction: null,
          maxFiles: 1,
        },
      ]);
      // Depois do save, a lista não tem mais diferença.
      expect(template.items.getNewItems()).toEqual([]);
      expect(template.items.getRemovedItems()).toEqual([]);
      expect(template.items.getUpdatedItems()).toEqual([]);
    });

    it('grava só os documentos que mudaram', async () => {
      const template = await given({
        companyId: acme.id,
        documents: [
          { label: 'RG', key: 'rg' },
          { label: 'CPF', key: 'cpf' },
        ],
      });
      const [rg, cpf] = template.documents;
      // Uma mudança no banco que o save não pode desfazer: só o RG mudou.
      await prisma.documentTemplateItem.update({
        where: { id: cpf.id.toString() },
        data: { label: 'CPF (alterado fora)' },
      });

      template.edit({
        name: template.name,
        documents: [
          { id: rg.id.toString(), label: 'RG novo', key: 'rg' },
          { id: cpf.id.toString(), label: 'CPF', key: 'cpf' },
        ],
      });
      await repository.save(template);

      expect((await rows(template)).map((row) => row.label)).toEqual([
        'RG novo',
        'CPF (alterado fora)',
      ]);
    });

    it('trocar a chave entre dois documentos funciona', async () => {
      const template = await given({ companyId: acme.id });
      const [rg, cpf] = template.documents;

      template.edit({
        name: template.name,
        documents: [
          { id: rg.id.toString(), label: 'RG', key: 'cpf' },
          { id: cpf.id.toString(), label: 'CPF', key: 'rg' },
        ],
      });
      await repository.save(template);

      expect((await rows(template)).map((row) => row.key)).toEqual([
        'cpf',
        'rg',
      ]);
    });

    it('um segundo save sem mudanças não repete a diferença', async () => {
      const template = await given({ companyId: acme.id });
      template.edit({
        name: template.name,
        documents: [...keep(template), { label: 'CNH', key: 'cnh' }],
      });
      await repository.save(template);

      await repository.save(template);

      expect(await rows(template)).toHaveLength(3);
    });
  });

  describe('alterações simultâneas', () => {
    it('recusa sobrescrever uma alteração de outra requisição', async () => {
      const template = await given({ companyId: acme.id });
      const first = await repository.findVisibleToCompany(
        acme.id.toString(),
        template.id.toString(),
      );
      const second = await repository.findVisibleToCompany(
        acme.id.toString(),
        template.id.toString(),
      );

      first!.edit({ name: unique('Primeira'), documents: keep(first!) });
      await repository.save(first!);
      second!.edit({
        name: unique('Segunda'),
        documents: [...keep(second!), { label: 'CNH', key: 'cnh' }],
      });

      await expect(repository.save(second!)).rejects.toBeInstanceOf(
        ConcurrentUpdateError,
      );
      // Nada da segunda foi gravado.
      expect(await rows(template)).toHaveLength(2);
    });

    it('recusa salvar um template excluído por outra requisição', async () => {
      const template = await given({ companyId: acme.id });
      const loaded = await repository.findVisibleToCompany(
        acme.id.toString(),
        template.id.toString(),
      );
      await repository.delete(template);

      loaded!.edit({ name: unique('Outra'), documents: keep(loaded!) });

      await expect(repository.save(loaded!)).rejects.toBeInstanceOf(
        ConcurrentUpdateError,
      );
      expect(
        await prisma.documentTemplate.count({
          where: { id: template.id.toString() },
        }),
      ).toBe(0);
    });
  });

  it('exclui o template e os documentos, e excluir de novo não falha', async () => {
    const template = await given({ companyId: acme.id });

    await repository.delete(template);
    await repository.delete(template);

    expect(
      await repository.findVisibleToCompany(
        acme.id.toString(),
        template.id.toString(),
      ),
    ).toBeNull();
    expect(await rows(template)).toEqual([]);
  });
});
