import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: '/telltale/',
  build: { outDir: '../dist', emptyOutDir: true, target: 'es2022' },
  // Keep manifold.wasm next to its script on the dev server.
  optimizeDeps: { exclude: ['manifold-3d'] },
});
