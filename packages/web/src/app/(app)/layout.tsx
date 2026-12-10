import { AppShell } from '@/components/layout/app-shell';

// Páginas logadas. O `proxy.ts` já mandou para o login quem chega sem o
// cookie de sessão; o AppShell carrega o usuário e monta a sidebar.
export default function AppLayout({ children }: LayoutProps<'/'>) {
  return <AppShell>{children}</AppShell>;
}
