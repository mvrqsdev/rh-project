import type { NextConfig } from 'next';

// Endereço do server. O navegador chama `/api/*` no próprio web, e o Next
// repassa ao server: o cookie de sessão fica no domínio do web, onde o
// `proxy.ts` o enxerga. Lido no build (`next build`) e no `next dev`.
const apiUrl = process.env.API_URL ?? 'http://localhost:4000';

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
  rewrites: async () => [
    {
      source: '/api/:path*',
      destination: `${apiUrl}/:path*`,
    },
  ],
};

export default nextConfig;
