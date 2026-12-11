/**
 * Cookie da sessão, gravado pelo server (`@nestjs/authentication`). Ele é
 * httpOnly: o web só sabe se existe (no `proxy.ts`), não lê o valor.
 */
export const SESSION_COOKIE = '__Host-sid';
