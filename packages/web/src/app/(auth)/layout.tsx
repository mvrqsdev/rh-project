// Páginas sem sessão: login, esqueci minha senha e os links dos e-mails.
export default function AuthLayout({ children }: LayoutProps<'/'>) {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-xl border border-zinc-200 bg-white p-8 shadow-sm">
        <p className="mb-6 text-center text-sm font-semibold uppercase tracking-wide text-brand-700">
          RH Admissões
        </p>
        {children}
      </div>
    </main>
  );
}
