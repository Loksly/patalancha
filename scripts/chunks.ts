/** How the build is cut: the sculpting worker shares its code with the page, and the first download has a ceiling. */
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { Plugin } from 'vite';

/**
 * A worker bundled on its own carries a second copy of the models and of the part of three.js they are
 * made with, all downloaded at boot. Built as one more entry of the page, it fetches the same files.
 */
export function sharedWorker(file = 'src/render/sculpt.worker.ts'): Plugin {
  const ID = 'virtual:sculpt-worker', RESOLVED = `\0${ID}`;
  let building = false;
  return {
    name: 'shared-worker',
    configResolved(config) { building = config.command === 'build'; },
    resolveId(id) { return id === ID ? RESOLVED : undefined; },
    load(id) {
      if (id !== RESOLVED) return;
      if (!building) return `export default '/${file}';`;
      const ref = this.emitFile({ type: 'chunk', id: resolve(file), name: 'sculpt' });
      return `export default import.meta.ROLLUP_FILE_URL_${ref};`;
    },
  };
}

/** Fails the build if what is fetched before anything can be played, page and worker, grows past `limit` KB. */
export function bootBudget(limit: number): Plugin {
  return {
    name: 'boot-budget',
    apply: 'build',
    generateBundle(_options, bundle) {
      const boot = new Set<string>();
      const take = (name: string): void => {
        const chunk = bundle[name];
        if (boot.has(name) || chunk?.type !== 'chunk') return;
        boot.add(name);
        chunk.imports.forEach(take);
      };
      for (const chunk of Object.values(bundle)) if (chunk.type === 'chunk' && chunk.isEntry) take(chunk.fileName);
      const size = [...boot].reduce((sum, name) => sum + gzipSync((bundle[name] as { code: string }).code, { level: 9 }).length, 0) / 1024;
      const line = `JavaScript at boot: ${size.toFixed(1)} KB compressed (limit ${limit})`;
      if (size > limit) this.error(line);
      this.info(line);
    },
  };
}
