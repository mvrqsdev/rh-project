import {
  authenticationOptions,
  firstAccessUrl,
} from './authentication-options';

describe('authenticationOptions', () => {
  const options = authenticationOptions({
    WEB_URL: 'https://app.empresa.com.br',
  });

  it('confia só na origem do web para usar o cookie de sessão', () => {
    expect(options.session?.trustedOrigins).toEqual([
      'https://app.empresa.com.br',
    ]);
  });

  it('manda o link de reset para a página do web, válido por 1h', () => {
    expect(options.passwordReset).toEqual({
      url: 'https://app.empresa.com.br/redefinir-senha',
      ttl: '1h',
    });
  });

  it('não emite JWT (sem accessToken): o web usa a sessão no servidor', () => {
    expect(options.accessToken).toBeUndefined();
  });

  it('guarda o navegador e o IP com a sessão', () => {
    expect(
      options.session?.metadata?.({
        headers: { 'user-agent': 'Firefox' },
        ip: '10.0.0.1',
      }),
    ).toEqual({ userAgent: 'Firefox', ip: '10.0.0.1' });
  });
});

describe('firstAccessUrl', () => {
  it('aponta para a página de primeiro acesso do web, com o token', () => {
    expect(firstAccessUrl('https://app.empresa.com.br', 'a-b_c')).toBe(
      'https://app.empresa.com.br/primeiro-acesso?token=a-b_c',
    );
  });
});
