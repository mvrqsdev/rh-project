import type { JsonObject } from '../types/json';

// Algo que aconteceu no domínio (ex.: documento recusado). O agregado cria o
// evento com `addDomainEvent`, e o repositório grava os eventos no outbox
// (`@nestjs/outbox`) na mesma transação do save. O relay entrega depois, de
// forma assíncrona, aos consumidores ligados na infra.
//
// Por isso o evento é só dados serializáveis: um `topic` e um `payload` com
// ids e valores simples, nunca a entidade, `Date` ou instâncias de classe.
// Datas vão como string ISO. Declare o payload com `type`: uma `interface`
// não é aceita como `JsonObject` pelo TypeScript.
//
//   export const DOCUMENT_REJECTED = 'documents.document-rejected';
//   export type DocumentRejectedEvent = DomainEvent<
//     typeof DOCUMENT_REJECTED,
//     { requestId: string; documentId: string; reason: string }
//   >;
export interface DomainEvent<
  TTopic extends string = string,
  TPayload extends JsonObject = JsonObject,
> {
  readonly topic: TTopic;
  readonly payload: TPayload;
}
