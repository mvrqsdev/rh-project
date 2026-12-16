import { MAX_COMPANY_LOGO_BYTES } from '@rh/contracts';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Activity } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/client';
import {
  createCompany,
  updateCompany,
  uploadCompanyLogo,
} from '@/lib/api/companies';
import { clearFlash, peekFlash } from '@/lib/flash';
import { makeAuthUser, makeCompany, renderWithClient } from '@/test/utils';
import { CompanyForm } from './company-form';

const navigation = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => navigation,
}));
vi.mock('@/lib/api/companies', () => ({
  createCompany: vi.fn(),
  updateCompany: vi.fn(),
  uploadCompanyLogo: vi.fn(),
}));

const me = makeAuthUser();
const png = () => new File(['png'], 'logo.png', { type: 'image/png' });

beforeEach(() => {
  clearFlash();
  // O jsdom não cria URLs de blob.
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  vi.clearAllMocks();
});

async function fillNew(cnpj = '11222333000181') {
  await userEvent.type(screen.getByLabelText('Nome'), 'Mérya');
  await userEvent.type(screen.getByLabelText('CNPJ'), cnpj);
}

function submit(name = 'Cadastrar empresa') {
  return userEvent.click(screen.getByRole('button', { name }));
}

describe('CompanyForm: cadastro', () => {
  it('mascara o CNPJ, cadastra e volta para a lista com o aviso', async () => {
    const created = makeCompany({ name: 'Mérya' });
    vi.mocked(createCompany).mockResolvedValue(created);
    renderWithClient(<CompanyForm />, { session: me });

    await fillNew();
    expect(screen.getByLabelText('CNPJ')).toHaveValue('11.222.333/0001-81');
    await submit();

    await waitFor(() =>
      expect(navigation.push).toHaveBeenCalledWith('/empresas'),
    );
    expect(createCompany).toHaveBeenCalledWith({
      name: 'Mérya',
      cnpj: '11.222.333/0001-81',
    });
    expect(uploadCompanyLogo).not.toHaveBeenCalled();
    expect(peekFlash('/empresas')).toMatchObject({
      tone: 'success',
      message: 'Mérya foi cadastrada.',
    });
  });

  it('depois de cadastrar, ao esconder a página, o formulário recomeça', async () => {
    // O Next esconde a página com <Activity> e a mostra de novo com o estado.
    vi.mocked(createCompany).mockResolvedValue(makeCompany({ name: 'Mérya' }));
    const { rerender } = renderWithClient(
      <Activity mode="visible">
        <CompanyForm />
      </Activity>,
      { session: me },
    );
    await fillNew();
    await submit();
    await waitFor(() => expect(navigation.push).toHaveBeenCalled());
    expect(
      screen.getByRole('button', { name: 'Cadastrar empresa' }),
    ).toBeDisabled();

    rerender(
      <Activity mode="hidden">
        <CompanyForm />
      </Activity>,
    );
    rerender(
      <Activity mode="visible">
        <CompanyForm />
      </Activity>,
    );

    expect(
      screen.getByRole('button', { name: 'Cadastrar empresa' }),
    ).toBeEnabled();
    expect(screen.getByLabelText('Nome')).toHaveValue('');
    expect(screen.getByLabelText('CNPJ')).toHaveValue('');
  });

  it('o preview da logo ganha uma URL nova quando a página volta', async () => {
    vi.mocked(URL.createObjectURL)
      .mockReturnValueOnce('blob:primeira')
      .mockReturnValueOnce('blob:segunda');
    const { rerender } = renderWithClient(
      <Activity mode="visible">
        <CompanyForm />
      </Activity>,
      { session: me },
    );
    await userEvent.upload(screen.getByLabelText('Logo'), png());
    expect(screen.getByAltText('Preview da nova logo')).toHaveAttribute(
      'src',
      'blob:primeira',
    );

    rerender(
      <Activity mode="hidden">
        <CompanyForm />
      </Activity>,
    );
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:primeira');
    rerender(
      <Activity mode="visible">
        <CompanyForm />
      </Activity>,
    );

    expect(screen.getByAltText('Preview da nova logo')).toHaveAttribute(
      'src',
      'blob:segunda',
    );
  });

  it('saindo sem salvar, o rascunho fica', async () => {
    const { rerender } = renderWithClient(
      <Activity mode="visible">
        <CompanyForm />
      </Activity>,
      { session: me },
    );
    await fillNew();

    rerender(
      <Activity mode="hidden">
        <CompanyForm />
      </Activity>,
    );
    rerender(
      <Activity mode="visible">
        <CompanyForm />
      </Activity>,
    );

    expect(screen.getByLabelText('Nome')).toHaveValue('Mérya');
  });

  it('corrige um dígito no meio do CNPJ sem o cursor pular', async () => {
    renderWithClient(<CompanyForm />, { session: me });
    const field = screen.getByLabelText('CNPJ');
    await userEvent.type(field, '11222333000181');

    // Cursor depois de "11.2": apaga o "2" e digita "9".
    await userEvent.type(field, '{Backspace}9', {
      initialSelectionStart: 4,
      initialSelectionEnd: 4,
    });

    expect(field).toHaveValue('11.922.333/0001-81');
  });

  it('aceita o CNPJ alfanumérico, em maiúsculas', async () => {
    vi.mocked(createCompany).mockResolvedValue(makeCompany());
    renderWithClient(<CompanyForm />, { session: me });

    await fillNew('12abc34501de35');
    expect(screen.getByLabelText('CNPJ')).toHaveValue('12.ABC.345/01DE-35');
    await submit();

    await waitFor(() =>
      expect(createCompany).toHaveBeenCalledWith({
        name: 'Mérya',
        cnpj: '12.ABC.345/01DE-35',
      }),
    );
  });

  it('valida nome e dígitos do CNPJ antes de chamar o server', async () => {
    renderWithClient(<CompanyForm />, { session: me });

    await userEvent.type(screen.getByLabelText('CNPJ'), '11222333000182');
    await submit();

    expect(
      await screen.findByText('CNPJ inválido. Confira os números.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Informe o nome da empresa.')).toBeInTheDocument();
    expect(createCompany).not.toHaveBeenCalled();
  });

  it('envia a logo escolhida depois de cadastrar, com preview', async () => {
    const created = makeCompany({ name: 'Mérya' });
    vi.mocked(createCompany).mockResolvedValue(created);
    vi.mocked(uploadCompanyLogo).mockResolvedValue({
      ...created,
      logoUrl: 'https://s3.test/logo.png',
    });
    renderWithClient(<CompanyForm />, { session: me });
    await fillNew();
    const logo = png();

    await userEvent.upload(screen.getByLabelText('Logo'), logo);
    expect(screen.getByAltText('Preview da nova logo')).toHaveAttribute(
      'src',
      'blob:preview',
    );
    expect(screen.getByText('logo.png será enviada ao salvar.')).toBeVisible();
    await submit();

    await waitFor(() =>
      expect(navigation.push).toHaveBeenCalledWith('/empresas'),
    );
    expect(uploadCompanyLogo).toHaveBeenCalledWith(created.id, logo);
  });

  it('desfazer tira a logo escolhida', async () => {
    vi.mocked(createCompany).mockResolvedValue(makeCompany());
    renderWithClient(<CompanyForm />, { session: me });
    await fillNew();

    await userEvent.upload(screen.getByLabelText('Logo'), png());
    await userEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
    expect(screen.getByText('Sem logo')).toBeVisible();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview');
    await submit();

    await waitFor(() => expect(navigation.push).toHaveBeenCalled());
    expect(uploadCompanyLogo).not.toHaveBeenCalled();
  });

  it.each([
    [
      'de outro tipo',
      new File(['gif'], 'logo.gif', { type: 'image/gif' }),
      'A logo deve ser uma imagem PNG, JPG ou WebP.',
    ],
    [
      'maior que 2 MB',
      new File([new Uint8Array(MAX_COMPANY_LOGO_BYTES + 1)], 'big.png', {
        type: 'image/png',
      }),
      'A logo deve ter até 2 MB.',
    ],
    [
      'vazia',
      new File([], 'vazia.png', { type: 'image/png' }),
      'O arquivo da logo está vazio.',
    ],
  ])('recusa a logo %s no formulário', async (_, file, message) => {
    const user = userEvent.setup({ applyAccept: false });
    renderWithClient(<CompanyForm />, { session: me });
    await fillNew();

    await user.upload(screen.getByLabelText('Logo'), file);
    await submit();

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(createCompany).not.toHaveBeenCalled();
  });

  it('CNPJ já cadastrado aparece no campo do CNPJ', async () => {
    vi.mocked(createCompany).mockRejectedValue(
      new ApiError(409, 'Já existe uma empresa com o CNPJ 11222333000181.'),
    );
    renderWithClient(<CompanyForm />, { session: me });
    await fillNew();

    await submit();

    expect(
      await screen.findByText(
        'Já existe uma empresa com o CNPJ 11222333000181.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('CNPJ')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(navigation.push).not.toHaveBeenCalled();
  });

  it('cadastrada mas com a logo recusada: segue para a edição com o aviso', async () => {
    const created = makeCompany({ name: 'Mérya' });
    vi.mocked(createCompany).mockResolvedValue(created);
    vi.mocked(uploadCompanyLogo).mockRejectedValue(
      new ApiError(400, 'A logo deve ser uma imagem PNG, JPG ou WebP.'),
    );
    renderWithClient(<CompanyForm />, { session: me });
    await fillNew();
    await userEvent.upload(screen.getByLabelText('Logo'), png());

    await submit();

    await waitFor(() =>
      expect(navigation.replace).toHaveBeenCalledWith(
        `/empresas/${created.id}`,
      ),
    );
    expect(navigation.push).not.toHaveBeenCalled();
    expect(peekFlash(`/empresas/${created.id}`)).toMatchObject({
      tone: 'error',
      message:
        'Mérya foi cadastrada, mas a logo não foi enviada: A logo deve ser uma imagem PNG, JPG ou WebP.',
    });
  });
});

describe('CompanyForm: edição', () => {
  const company = makeCompany({
    name: 'Mérya',
    cnpj: '11222333000181',
    logoUrl: 'https://s3.test/atual.png',
  });

  it('começa dos dados da empresa, com o CNPJ mascarado e a logo atual', () => {
    renderWithClient(<CompanyForm company={company} />, { session: me });

    expect(screen.getByLabelText('Nome')).toHaveValue('Mérya');
    expect(screen.getByLabelText('CNPJ')).toHaveValue('11.222.333/0001-81');
    expect(screen.getByAltText('Logo atual')).toHaveAttribute(
      'src',
      'https://s3.test/atual.png',
    );
  });

  it('salva nome e CNPJ alterados', async () => {
    vi.mocked(updateCompany).mockResolvedValue({
      ...company,
      name: 'Mérya RH',
    });
    renderWithClient(<CompanyForm company={company} />, { session: me });

    await userEvent.type(screen.getByLabelText('Nome'), ' RH');
    await submit('Salvar alterações');

    await waitFor(() =>
      expect(navigation.push).toHaveBeenCalledWith('/empresas'),
    );
    expect(updateCompany).toHaveBeenCalledWith(company.id, {
      name: 'Mérya RH',
      cnpj: '11.222.333/0001-81',
    });
    expect(peekFlash('/empresas')?.message).toBe(
      'Alterações em Mérya RH salvas.',
    );
  });

  it('trocando só a logo, não regrava nome e CNPJ', async () => {
    vi.mocked(uploadCompanyLogo).mockResolvedValue(company);
    renderWithClient(<CompanyForm company={company} />, { session: me });
    const logo = png();

    await userEvent.upload(screen.getByLabelText('Logo'), logo);
    await submit('Salvar alterações');

    await waitFor(() =>
      expect(navigation.push).toHaveBeenCalledWith('/empresas'),
    );
    expect(updateCompany).not.toHaveBeenCalled();
    expect(uploadCompanyLogo).toHaveBeenCalledWith(company.id, logo);
  });

  it('logo recusada pelo server: fica na página, com o erro no campo', async () => {
    vi.mocked(updateCompany).mockResolvedValue({
      ...company,
      name: 'Mérya RH',
    });
    vi.mocked(uploadCompanyLogo).mockRejectedValueOnce(
      new ApiError(400, 'A logo deve ter até 2 MB.'),
    );
    renderWithClient(<CompanyForm company={company} />, { session: me });
    const logo = png();

    await userEvent.type(screen.getByLabelText('Nome'), ' RH');
    await userEvent.upload(screen.getByLabelText('Logo'), logo);
    await submit('Salvar alterações');

    expect(
      await screen.findByText('A logo deve ter até 2 MB.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'O nome e o CNPJ foram salvos, mas a logo não foi enviada.',
    );
    expect(navigation.push).not.toHaveBeenCalled();

    // Tentando de novo, só a logo vai: o nome já foi salvo.
    vi.mocked(uploadCompanyLogo).mockResolvedValue(company);
    await submit('Salvar alterações');

    await waitFor(() =>
      expect(navigation.push).toHaveBeenCalledWith('/empresas'),
    );
    expect(updateCompany).toHaveBeenCalledTimes(1);
    expect(uploadCompanyLogo).toHaveBeenLastCalledWith(company.id, logo);
  });

  it('depois da logo recusada, escolher outro arquivo tira o erro', async () => {
    vi.mocked(uploadCompanyLogo).mockRejectedValueOnce(
      new ApiError(400, 'A logo deve ser uma imagem PNG, JPG ou WebP.'),
    );
    renderWithClient(<CompanyForm company={company} />, { session: me });

    await userEvent.upload(screen.getByLabelText('Logo'), png());
    await submit('Salvar alterações');
    expect(
      await screen.findByText('A logo deve ser uma imagem PNG, JPG ou WebP.'),
    ).toBeInTheDocument();

    await userEvent.upload(
      screen.getByLabelText('Logo'),
      new File(['png'], 'outra.png', { type: 'image/png' }),
    );

    expect(
      await screen.findByText('outra.png será enviada ao salvar.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('A logo deve ser uma imagem PNG, JPG ou WebP.'),
    ).not.toBeInTheDocument();
  });

  it('alteração simultânea aparece acima do formulário', async () => {
    vi.mocked(updateCompany).mockRejectedValue(
      new ApiError(
        409,
        'O registro foi alterado por outra operação. Tente de novo.',
      ),
    );
    renderWithClient(<CompanyForm company={company} />, { session: me });

    await userEvent.type(screen.getByLabelText('Nome'), ' RH');
    await submit('Salvar alterações');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'O registro foi alterado por outra operação. Tente de novo.',
    );
    expect(screen.getByLabelText('CNPJ')).not.toHaveAttribute('aria-invalid');
  });
});
