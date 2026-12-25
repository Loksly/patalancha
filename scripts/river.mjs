// Usage: node scripts/river.mjs [runs] [bosses, e.g. 6,12] — where on the endless river the bots fall, picking
// their doors at random. Each bot swims in its own process.
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const runs = Number(process.argv[2]) || 24, bosses = (process.argv[3] || '6,12').split(',').map(Number);
/** Nobody should get past 30: stop there. */
const MOST = 31, CHUNKS = 3;

async function measure(kind, chunk) {
  const server = await createServer({ configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
  try {
    const river = await server.ssrLoadModule('/src/levels/river.ts');
    const { LEVELS } = await server.ssrLoadModule('/src/levels/index.ts');
    const { createBot, step } = await server.ssrLoadModule('/src/sim/index.ts');
    const { Rng } = await server.ssrLoadModule('/src/sim/rng.ts');
    const store = await server.ssrLoadModule('/src/store/river.ts');
    // For trying things out: TUNE='{"ramp":1.2}' CAPS='{"damage":1}'.
    Object.assign(river.TUNING, JSON.parse(process.env.TUNE ?? '{}'));
    Object.assign(store.DOOR_MAX, JSON.parse(process.env.CAPS ?? '{}'));
    const beaten = LEVELS.filter((l) => bosses.includes(l.id)), out = [];
    for (let i = 1 + chunk; i <= runs; i += CHUNKS) {
      let run = river.newRun(i * 7919, 'normal', 0);
      const picks = new Rng(i);
      while (run.stretch < MOST) {
        const g = river.startStretch(run, beaten), bot = createBot(kind, i * 100 + run.stretch);
        while (g.phase === 'play' && g.ticks < 60 * 300) step(g, bot(g));
        if (g.phase !== 'won') break;
        run = river.cross(run, g);
        if (run.choosing) { const doors = river.offer(run); run = river.choose(run, doors[picks.int(doors.length)]); }
      }
      out.push({ fell: run.stretch + 1, safe: run.safe, rooted: run.stretch >= MOST });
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
  }
}
