// Catálogo dos e-mails que a aplicação envia. Cada e-mail é um `template`
// (o nome do arquivo de template na infra) e os `data` que ele mostra, só com
// valores simples (datas já formatadas, como texto).
//
// Para criar um e-mail, adicione o tipo aqui e inclua na união `Email`. O
// TypeScript passa a exigir a classe do e-mail e o exemplo de pré-visualização
// em `src/infra/mail/mails.ts` (veja o README do server).

// Diagnóstico: confirma que o envio funciona num ambiente novo.
export interface TestEmail {
  template: 'test-email';
  data: { name: string };
}

// "Esqueci minha senha" (#17). `expiresAt` já formatado em pt-BR.
export interface PasswordResetEmail {
  template: 'password-reset';
  data: { name: string; url: string; expiresAt: string };
}

// Link de primeiro acesso, no cadastro e nos reenvios (#23). `expiresAt` já
// formatado em pt-BR.
export interface FirstAccessEmail {
  template: 'first-access';
  data: { name: string; url: string; expiresAt: string };
}

export type Email = TestEmail | PasswordResetEmail | FirstAccessEmail;

export type EmailTemplate = Email['template'];
