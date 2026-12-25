// Usage: npm run courses [-- --grow] — tries seeds with the bots and writes the good ones.
// Without flags it fills the list up to its first size; --grow appends one more round. --fresh starts over,
// which is refused once there is a list: it is published, and links and ghosts point at its entries.
// --grow --pool appends to La Piscina's lists instead, for the ranks that offer them.
import { fork } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism, setPriority } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = fileURLToPath(new URL('../src/levels/courses/approved.ts', import.meta.url));
const load = async () => {
  const server = await createServer({ root, configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
  const module = (path) => server.ssrLoadModule(`/src/${path}`);
  return { server, module };
};

/** Themes by position, round after round: no two neighbours alike, the last and the first included. */
const ROUNDS = [[0, 1, 2, 3, 4, 5, 6], [2, 0, 5, 1, 6, 3, 4], [1, 5, 3, 0, 2, 4, 6]];
const TRIES = 60;
/** La Piscina's: the ranks that offer them, the themes of one --grow by position, and the most on screen. */
const POOL_RANKS = [5, 6, 7], POOL_ROUND = [0, 1, 2, 3, 0, 2, 1, 3, 1, 0, 3, 2, 1, 3], MOST_SEEN = 700;
const poolOut = fileURLToPath(new URL('../src/levels/pool/approved.ts', import.meta.url));

async function worker() {
  const { server, module } = await load();
  const { judge } = await module('levels/courses/accept.ts');
  const { buildCourse, openingOf } = await module('levels/courses/build.ts');
  const { levelPrint } = await module('ghost/recording.ts');
  const { buildPool, openingOfPool } = await module('levels/pool/build.ts');
  const { playLevel, routes } = await module('levels/balance.ts');
  /** On top of the bots' verdict: nobody, however they play, sees more than a phone can draw or loses Grime to the cap. */
  const fits = (level) => routes(level).every((route) => [['expert', 1], ['clumsy', 1], ['clumsy', 2], ['clumsy', 3], ['idle', 1]].every(([kind, n]) => {
    const r = playLevel(level, kind, n, undefined, route);
    return r.tide <= MOST_SEEN && !r.dropped;
  }));
  process.on('message', (task) => {
    if (!task) { void server.close().then(() => process.disconnect()); return; }
    const { job, rank, seed, pool } = task;
    const build = pool ? buildPool : buildCourse;
    const level = build(rank, seed), v = judge(level, rank);
    const why = v.ok && pool && !fits(level) ? 'too crowded' : v.why;
    process.send({ job, seed, why, found: !why && v.ok && { seed, stars: v.stars, print: levelPrint(build(rank, seed, v.stars)), opening: (pool ? openingOfPool : openingOf)(seed), wins: v.wins, played: v.played } });
  });
  process.send({});
}

/**
 * Hands out one seed at a time, in order, to whichever process is free, so no process is left idle.
 * The seeds kept are the lowest good ones, whatever order the verdicts come back in.
 */
function queue(jobs, settled) {
  const open = () => jobs.filter((j) => j.found.length < j.need && j.tried < TRIES);
  return {
    next() {
      // The job furthest from done with the least already on its way.
      const job = open().sort((a, b) => (a.found.length + a.busy) / a.need - (b.found.length + b.busy) / b.need)[0];
      if (!job) return null;
      let seed;
      do seed = job.from + job.k++ * job.step + job.theme; while (job.taken.includes(seed));
      job.tried++;
      job.busy++;
      return { job: jobs.indexOf(job), rank: job.rank, seed, pool: job.step !== 7 };
    },
    done(m) {
      const job = jobs[m.job];
      job.busy--;
      if (m.found) job.found.push(m.found);
      else job.why[m.why] = (job.why[m.why] ?? 0) + 1;
      // With every seed of a rank judged: if its openings cannot be told apart yet, look for one more of each theme.
      const rank = jobs.filter((j) => j.rank === job.rank);
      if (rank.every((j) => !j.busy && (j.found.length >= j.need || j.tried >= TRIES)) && !settled(job.rank)) for (const j of rank) j.need++;
    },
  };
}

/** One seed for every position, of its theme, never opening like the one before. */
function arrange(themes, pools, before, used = new Set()) {
  if (!themes.length) return [];
  for (const c of pools[themes[0]]) {
    if (c.opening === before || used.has(c)) continue;
    used.add(c);
    const rest = arrange(themes.slice(1), pools, c.opening, used);
    if (rest) return [c, ...rest];
    used.delete(c);
  }
  return null;
}

async function main() {
  const began = Date.now(), flags = process.argv.slice(2);
  const { server, module } = await load();
  const pool = flags.includes('--pool');
  const openingOf = pool ? (await module('levels/pool/build.ts')).openingOfPool : (await module('levels/courses/build.ts')).openingOf;
  const published = pool ? (await module('levels/pool/approved.ts')).APPROVED_POOL : (await module('levels/courses/approved.ts')).APPROVED;
  const { EXTRA_FROM } = await module('levels/courses/extras.ts');
  await server.close();
  if (pool && !flags.includes('--grow')) {
    console.error('--pool only appends: npm run courses -- --grow --pool');
    process.exitCode = 1;
    return;
  }
  /** Themes of a list and how its seeds are spaced. */
  const kinds = pool ? 4 : 7, first = pool ? EXTRA_FROM : 0;
  if (flags.includes('--fresh') && published.some((list) => list.length)) {
    console.error(`--fresh refused: the approved courses are published and frozen.
Links and ghosts point at these seeds, so the list only grows (npm run courses -- --grow).
A change of content goes into a new version of the generator, next to this one.`);
    process.exitCode = 1;
    return;
  }
  const old = published;
  const lists = Array.from({ length: 8 }, (_, r) => [...(old[r] ?? [])]);
  const size = 7 * ROUNDS.length;
  const jobs = [], slots = lists.map((list, rank) => {
    const goal = pool ? (POOL_RANKS.includes(rank) ? list.length + POOL_ROUND.length : list.length)
      : flags.includes('--grow') ? list.length + 7 : Math.max(size, list.length);
    const themes = [];
    for (let i = list.length; i < goal; i++) themes.push(pool ? POOL_ROUND[i % POOL_ROUND.length] : ROUNDS[Math.floor(i / 7) % ROUNDS.length][i % 7]);
    for (let theme = 0; theme < kinds; theme++) {
      const need = themes.filter((t) => t === theme).length;
      // Each rank starts from seeds of its own.
      if (need) jobs.push({ rank, theme, need, taken: list.map((e) => e[0]), from: first, step: kinds, k: rank * 1000 + (pool ? 0 : 1), tried: 0, busy: 0, found: [], why: {} });
    }
    return themes;
  });
  // Low priority and cores to spare: the computer stays usable.
  const workers = Math.max(1, Math.min(10, Math.floor(availableParallelism() * 0.65), jobs.length));
  /** The courses of a rank, from the lowest good seeds of each of its jobs, or nothing if they do not fit yet. */
  const pick = (rank) => {
    const themes = slots[rank];
    const pools = Array.from({ length: kinds }, (_, t) => {
      const job = jobs.find((j) => j.rank === rank && j.theme === t);
      return job ? [...job.found].sort((a, b) => a.seed - b.seed).slice(0, job.need) : [];
    });
    // Checked first: with too few seeds the search would try every order before giving up.
    if (themes.some((t) => pools[t].length < themes.filter((o) => o === t).length)) return null;
    return arrange(themes, pools, lists[rank].length ? openingOf(lists[rank].at(-1)[0]) : -1);
  };
  // A rank whose themes have all run out of tries is as settled as it will ever be.
  const tasks = queue(jobs, (rank) => !!pick(rank) || jobs.every((j) => j.rank !== rank || j.tried >= TRIES));
  await Promise.all(Array.from({ length: workers }, () => new Promise((resolve, reject) => {
    const child = fork(fileURLToPath(import.meta.url), ['--worker']);
    setPriority(child.pid, 10);
    child.on('message', (m) => {
      if (m.job !== undefined) tasks.done(m);
      child.send(tasks.next());
    });
    child.on('exit', (code) => (code ? reject(new Error(`worker left with ${code}`)) : resolve()));
  })));

  const short = [];
  lists.forEach((list, rank) => {
    if (pool && !POOL_RANKS.includes(rank)) return;
    let wins = 0, played = 0;
    const picked = pick(rank);
    if (!picked) short.push(`rank ${rank}: not enough seeds that fit`);
    for (const c of picked ?? []) {
      list.push([c.seed, c.stars[0], c.stars[1], c.print]);
      wins += c.wins; played += c.played;
    }
    const tries = jobs.filter((j) => j.rank === rank);
    const why = {};
    for (const r of tries) for (const [k, n] of Object.entries(r.why)) why[k] = (why[k] ?? 0) + n;
    console.log(`rank ${rank}: ${list.length} courses, ${tries.reduce((a, r) => a + r.tried, 0)} seeds tried, random players win ${played ? Math.round((100 * wins) / played) : '-'} %`);
    console.log(`  turned down: ${Object.entries(why).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ') || 'none'}`);
  });
  const thin = jobs.filter((j) => j.tried >= TRIES / 2).map((j) => `rank ${j.rank} theme ${j.theme} (${j.found.length} of ${j.tried})`);
  if (thin.length) console.log(`hard to fill: ${thin.join(', ')}`);
  if (short.length) {
    console.log(`\nFAIL\n  ${short.join('\n  ')}`);
    process.exitCode = 1;
  } else {
    const file = pool ? poolOut : out, name = pool ? 'APPROVED_POOL' : 'APPROVED';
    const source = readFileSync(file, 'utf8');
    const head = source.slice(0, source.indexOf(`export const ${name}`));
    writeFileSync(file, `${head}export const ${name}: readonly (readonly Entry[])[] = [\n${lists.map((l) => `  ${JSON.stringify(l)},\n`).join('')}];\n`);
  }
  console.log(`${((Date.now() - began) / 1000).toFixed(0)} s with ${workers} processes`);
}

if (process.argv.includes('--worker')) await worker();
else await main();
