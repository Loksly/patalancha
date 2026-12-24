import { defineConfig } from 'vitest/config';
import { bootBudget, sharedWorker } from './scripts/chunks';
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
    define: { __FIELD__: JSON.stringify(field), __VERSION__: JSON.stringify(version), __BUILT__: JSON.stringify(field ? new Date().toLocaleString('sv').slice(5, 16) : '') },
    // The field build is for the home network over plain HTTP: no service worker there.
    plugins: [sharedWorker(), bootBudget(300), ...(field ? [fieldServer()] : [pwa()])],
    // lookdev.html is a development page: only index.html is built.
    // A phone that reopens an old tab must not bring back an old build with it.
    preview: field ? { headers: { 'Cache-Control': 'no-store' } } : {},
    // Whole levels are played in the tests: a busy computer needs longer than the usual five seconds.
    // The style sheets are read by a test, which would otherwise find them empty.
    test: { testTimeout: 30_000, css: { include: /src\/ui\/.+\.css/ } },
    // The polyfill only brings forward a download that old browsers make anyway, and costs every player.
    build: { modulePreload: { polyfill: false }, rollupOptions: { input: 'index.html' }, chunkSizeWarningLimit: 900, outDir: field ? 'dist-field' : 'dist' },
  };
});
