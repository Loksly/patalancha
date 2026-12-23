// Usage: npm run balance [-- <level id>] — plays every level headless with the three bots.
import { createServer } from 'vite';

const server = await createServer({ configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
try {
  const { playLevel, report, tacticReport } = await server.ssrLoadModule('/src/levels/balance.ts');
  const { LEVELS } = await server.ssrLoadModule('/src/levels/index.ts');
  const only = Number(process.argv[2]);
  const failures = [];
  for (const level of LEVELS) {
    if (only && level.id !== only) continue;
    const r = report(level, playLevel);
    console.log(r.line);
    failures.push(...r.failures);
  }
  if (!only) {
    const t = tacticReport(LEVELS);
    console.log(t.line);
    failures.push(...t.failures);
  }
  console.log(failures.length ? `\nFAIL\n  ${failures.join('\n  ')}` : '\nOK: all invariants hold');
  process.exitCode = failures.length ? 1 : 0;
} finally {
  await server.close();
}
