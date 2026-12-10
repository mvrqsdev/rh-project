// Importado antes de tudo no seed (`main.ts`): o ConfigModule valida o env
// quando o AppModule é carregado, então a variável precisa existir antes.
// O seed não entrega mensagens do outbox: isso é do server.
process.env.OUTBOX_RELAY = 'off';
