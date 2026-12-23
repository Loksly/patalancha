import { defineConfig } from 'vite';
import pkg from './package.json' with { type: 'json' };
import { fieldServer } from './scripts/field-server';
import { pwa } from './scripts/pwa';

const { version } = pkg;

export default defineConfig(({ mode }) => {
  // Home testing on real devices: `npm run field`. Everything about it is compiled out of normal builds.
  const field = mode === 'field';
  return {
    // Relative paths, so the build works from any folder (project pages included).
    base: './',
    define: { __FIELD__: JSON.stringify(field), __VERSION__: JSON.stringify(version) },
    // The field build is for the home network over plain HTTP: no service worker there.
    plugins: field ? [fieldServer()] : [pwa()],
    // lookdev.html is a development page: only index.html is built.
    build: { rollupOptions: { input: 'index.html' }, chunkSizeWarningLimit: 900, outDir: field ? 'dist-field' : 'dist' },
  };
});
