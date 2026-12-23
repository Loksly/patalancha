/** Build step: a content security policy in the page, and the service worker with its precache list. */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import type { Plugin } from 'vite';

const POLICY = [
  "default-src 'self'", "script-src 'self'", "style-src 'self'", "img-src 'self' data: blob:", "font-src 'self' data:",
  "connect-src 'self'", "worker-src 'self'", "manifest-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'none'",
].join('; ');

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));

export function pwa(): Plugin {
  let out = 'dist';
  return {
    name: 'patalancha-pwa',
    apply: 'build',
    configResolved(config) { out = resolve(config.root, config.build.outDir); },
    // After the charset, before anything that could load.
    transformIndexHtml: (html) => html.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n    <meta http-equiv="Content-Security-Policy" content="${POLICY}">`),
    closeBundle() {
      // The oldest font format is never fetched by a browser that can run the game.
      const files = walk(out).filter((f) => !/(\.woff|\.map|sw\.js)$/.test(f)).sort();
      const hash = createHash('sha256');
      for (const f of files) hash.update(relative(out, f)).update(readFileSync(f));
      const list = files.map((f) => `./${relative(out, f).replaceAll('\\', '/')}`);
      const template = readFileSync(new URL('../src/pwa/sw.js', import.meta.url), 'utf8');
      writeFileSync(join(out, 'sw.js'), template.replace("__HASH__", hash.digest('hex').slice(0, 12)).replace('= __FILES__', `= ${JSON.stringify(list)}`));
    },
  };
}
