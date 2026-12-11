import type { Metadata } from 'next';
import { Welcome } from '@/components/layout/welcome';

export const metadata: Metadata = { title: 'Início' };

export default function HomePage() {
  return <Welcome />;
}
