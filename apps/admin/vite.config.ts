import { vanillaExtractPlugin } from '@vanilla-extract/vite-plugin';
import react from '@vitejs/plugin-react';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// Admin: SPA estática. Em desenvolvimento, /api vai para o BFF; em produção, o nginx faz o mesmo proxy.
const proxy = { '/api': { target: process.env.BFF_URL ?? 'http://localhost:8080', rewrite: (requestPath: string) => requestPath.replace(/^\/api/, '') } };

// @openlab-ui/core publica só o fonte (.css.ts) em src/, sem "exports": mesmo alias usado no repositório openlab-software/ui.
const core = join(dirname(createRequire(import.meta.url).resolve('@openlab-ui/core/package.json')), 'src');

export default defineConfig({
  resolve: { alias: { '@openlab-ui/core': core, '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  plugins: [react(), vanillaExtractPlugin()],
  server: { port: 5173, proxy },
  preview: { port: 5173, proxy },
});
