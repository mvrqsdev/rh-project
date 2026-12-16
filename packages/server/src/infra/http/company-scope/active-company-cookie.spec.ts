import type { Request, Response } from 'express';
import {
  ACTIVE_COMPANY_COOKIE,
  readActiveCompanyCookie,
  writeActiveCompanyCookie,
} from './active-company-cookie';

function requestWith(cookie?: string): Request {
  return { headers: cookie === undefined ? {} : { cookie } } as Request;
}

describe('active company cookie', () => {
  it('lê o cookie entre os outros', () => {
    expect(
      readActiveCompanyCookie(
        requestWith(`__Host-sid=abc; ${ACTIVE_COMPANY_COOKIE}=c1; x=y`),
      ),
    ).toBe('c1');
  });

  it('a primeira ocorrência vale', () => {
    expect(
      readActiveCompanyCookie(
        requestWith(`${ACTIVE_COMPANY_COOKIE}=c1; ${ACTIVE_COMPANY_COOKIE}=c2`),
      ),
    ).toBe('c1');
  });

  it('sem cookie, vazio ou com nome parecido: nada', () => {
    expect(readActiveCompanyCookie(requestWith())).toBeUndefined();
    expect(
      readActiveCompanyCookie(requestWith(`${ACTIVE_COMPANY_COOKIE}=`)),
    ).toBeUndefined();
    expect(
      readActiveCompanyCookie(requestWith(`x${ACTIVE_COMPANY_COOKIE}=c1`)),
    ).toBeUndefined();
  });

  it('grava httpOnly, Secure, SameSite=Lax e Path=/; null apaga', () => {
    const response = { cookie: jest.fn(), clearCookie: jest.fn() };

    writeActiveCompanyCookie(response as unknown as Response, 'c1');
    writeActiveCompanyCookie(response as unknown as Response, null);

    expect(response.cookie).toHaveBeenCalledWith(
      ACTIVE_COMPANY_COOKIE,
      'c1',
      expect.objectContaining({
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: '/',
      }),
    );
    expect(response.clearCookie).toHaveBeenCalledWith(
      ACTIVE_COMPANY_COOKIE,
      expect.objectContaining({ path: '/', secure: true }),
    );
  });
});
