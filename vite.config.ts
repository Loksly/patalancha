import { defineConfig } from 'vite';

export default defineConfig({
  // Relative paths, so the build works from any folder (project pages included).
  base: './',
  // lookdev.html is a development page: only index.html is built.
  build: { rollupOptions: { input: 'index.html' }, chunkSizeWarningLimit: 900 },
});
