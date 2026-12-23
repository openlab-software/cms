import { vanillaExtractPlugin } from '@vanilla-extract/vite-plugin';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { LIBRARY_VARIABLE_PREFIX } from './src/ui/library.ts';

// Admin: SPA estática. Em desenvolvimento, /api vai para o BFF; em produção, o nginx faz
// o mesmo proxy.
const proxy = {
  '/api': {
    target: process.env.BFF_URL ?? 'http://localhost:8080',
    rewrite: (requestPath: string) => requestPath.replace(/^\/api/, ''),
  },
};

// @openlab-ui/core publica só o fonte (.css.ts) em src/, sem "exports": mesmo alias usado
// no repositório openlab-software/ui.
const core = join(
  dirname(createRequire(import.meta.url).resolve('@openlab-ui/core/package.json')),
  'src',
);

// Sem as variáveis esperadas, os componentes voltariam ao preto e branco sem nenhum erro:
// melhor parar aqui.
const libraryStyles = readFileSync(
  createRequire(import.meta.url).resolve('@openlab-ui/react/styles.css'),
  'utf8',
);
if (!libraryStyles.includes(`${LIBRARY_VARIABLE_PREFIX}0:`))
  throw new Error(
    'O @openlab-ui/react mudou os nomes das variáveis de cor: atualize ' +
      'LIBRARY_VARIABLE_PREFIX em src/ui/library.ts.',
  );

export default defineConfig({
  resolve: {
    alias: {
      '@openlab-ui/core': core,
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  plugins: [react(), vanillaExtractPlugin()],
  server: { port: 5173, proxy },
  preview: { port: 5173, proxy },
});
