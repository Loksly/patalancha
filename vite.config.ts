import { defineConfig } from 'vite';
import { fieldServer } from './scripts/field-server';

export default defineConfig(({ mode }) => {
  // Home testing on real devices: `npm run field`. Everything about it is compiled out of normal builds.
  const field = mode === 'field';
  return {
    // Relative paths, so the build works from any folder (project pages included).
    base: './',
    define: { __FIELD__: JSON.stringify(field) },
    plugins: field ? [fieldServer()] : [],
    // lookdev.html is a development page: only index.html is built.
    build: { rollupOptions: { input: 'index.html' }, chunkSizeWarningLimit: 900, outDir: field ? 'dist-field' : 'dist' },
  };
});
