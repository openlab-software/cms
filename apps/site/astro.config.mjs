import node from '@astrojs/node';
import react from '@astrojs/react';
import { vanillaExtractPlugin } from '@vanilla-extract/vite-plugin';
import { defineConfig } from 'astro/config';

// Site público: SSR com Astro + ilhas React só onde o bloco pede hidratação (hydrate !=
// none).
export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  integrations: [react()],
  server: { host: true, port: 4321 },
  security: { checkOrigin: false },
  vite: {
    plugins: [vanillaExtractPlugin()],
    ssr: { noExternal: [/^@cms\//] },
  },
});
