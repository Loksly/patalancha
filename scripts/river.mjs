// Usage: node scripts/river.mjs [runs] [bosses, e.g. 6,12] — where on the endless river the bots fall, picking
// their doors at random. Each bot swims in its own process.
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const runs = Number(process.argv[2]) || 24, bosses = (process.argv[3] || '6,12').split(',').map(Number);
/** Nobody should get past 30: stop there. */
const MOST = 31, CHUNKS = 6;

async function measure(kind, chunk) {
  const server = await createServer({ configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
  try {
    const river = await server.ssrLoadModule('/src/levels/river.ts');
    const { LEVELS } = await server.ssrLoadModule('/src/levels/index.ts');
    const { createBot, step } = await server.ssrLoadModule('/src/sim/index.ts');
    const { Rng } = await server.ssrLoadModule('/src/sim/rng.ts');
    const store = await server.ssrLoadModule('/src/store/river.ts');
    // For trying things out: TUNE='{"ramp":1.2}' CAPS='{"damage":1}' DIFF=storm.
    Object.assign(river.TUNING, JSON.parse(process.env.TUNE ?? '{}'));
    Object.assign(store.DOOR_MAX, JSON.parse(process.env.CAPS ?? '{}'));
    const beaten = LEVELS.filter((l) => bosses.includes(l.id)), out = [];
    for (let i = 1 + chunk; i <= runs; i += CHUNKS) {
      let run = river.newRun(i * 7919, process.env.DIFF ?? 'normal', 0);
      const picks = new Rng(i), stretches = [];
      while (run.stretch < MOST) {
        const g = river.startStretch(run, beaten), bot = createBot(kind, i * 100 + run.stretch);
        let sight = 0, alive = 0;
        while (g.phase === 'play' && g.ticks < 60 * 300) {
          step(g, bot(g));
          if (g.ticks % 6) continue;
          const e = g.enemies;
          let near = 0;
          for (let j = 0; j < e.high; j++) if (e.alive[j] && e.s[j] - g.flock.s < 45) near++;
          sight = Math.max(sight, near);
          alive = Math.max(alive, e.count);
        }
        stretches.push({ n: run.stretch + 1, won: g.phase === 'won', ducks: Math.round(g.flock.n), sight, alive, dropped: g.dropped, life: g.mods.grimeLife });
        if (g.phase !== 'won') break;
        run = river.cross(run, g);
        if (run.choosing) { const doors = river.offer(run); run = river.choose(run, doors[picks.int(doors.length)]); }
      }
      out.push({ fell: run.stretch + 1, safe: run.safe, stretches });
    }
    return out;
  } finally {
    await server.close();
  }
}

if (process.send) process.send(await measure(process.argv[4], Number(process.argv[5])), () => process.disconnect());
else {
  const results = await Promise.all((process.env.BOTS?.split(',') ?? ['clumsy', 'expert']).map((kind) => Promise.all([...Array(CHUNKS)].map((_, chunk) => new Promise((done, fail) => {
    const child = fork(fileURLToPath(import.meta.url), [String(runs), bosses.join(','), kind, String(chunk)]);
    child.on('message', done);
    child.on('exit', (code) => code && fail(new Error(`${kind}: ${code}`)));
  }))).then((parts) => [kind, parts.flat()])));
  console.log(`${runs} runs each, bosses ${bosses.join(',')}; stretch where the flock falls`);
  for (const [kind, list] of results) {
    const mid = (a) => (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2;
    const at = list.map((r) => r.fell).sort((a, b) => a - b), count = {};
    for (const n of at) count[n] = (count[n] ?? 0) + 1;
    console.log(`${kind.padEnd(6)} median ${mid(at)}  range ${at[0]}-${at.at(-1)}  ducks saved (median) ${mid(list.map((r) => r.safe).sort((a, b) => a - b))}`);
    console.log(`       ${Object.entries(count).map(([n, c]) => `${n}:${c}`).join('  ')}`);
    if (process.env.BRIEF) continue;
    console.log('  stretch  life  reach  fell   share  ducks  in sight  alive  dropped');
    for (let n = 1; n < MOST; n++) {
      const rows = list.flatMap((r) => r.stretches.filter((s) => s.n === n));
      if (!rows.length) break;
      const fell = rows.filter((s) => !s.won).length, ends = rows.filter((s) => s.won).map((s) => s.ducks).sort((a, b) => a - b);
      const most = (key) => Math.max(...rows.map((s) => s[key]));
      console.log(`  ${String(n).padStart(7)}  ${rows[0].life.toFixed(1).padStart(4)}  ${String(rows.length).padStart(5)}  ${String(fell).padStart(4)}  ${`${Math.round((100 * fell) / rows.length)}%`.padStart(5)}  ${String(ends.length ? mid(ends) : '-').padStart(5)}  ${String(most('sight')).padStart(8)}  ${String(most('alive')).padStart(5)}  ${String(rows.reduce((a, s) => a + s.dropped, 0)).padStart(7)}`);
    }
  }
}
