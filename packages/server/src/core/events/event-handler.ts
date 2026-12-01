// Handler de evento de domínio (ex.: enviar e-mail quando um documento é
// recusado). Fica no `application` do contexto e registra seus callbacks com
// `DomainEvents.register` em `setupSubscriptions`, chamado pela infra.
export interface EventHandler {
  setupSubscriptions(): void;
}
