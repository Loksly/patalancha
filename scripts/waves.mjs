// Usage: npm run waves [-- --pairs] — the expert rides every wave of 2027. With --pairs, every pair of
// tactics on every course a wave can land on: how the list in progress/daily.ts was chosen.
import { fork } from 'node:child_process';
import { availableParallelism, setPriority } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const load = async () => {
  const server = await createServer({ root, configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
  const module = (path) => server.ssrLoadModule(`/src/${path}`);
  return { server, module };
};

async function worker() {
  const { server, module } = await load();
  const { expertWins } = await module('levels/waves.ts');
  process.on('message', (task) => {
    if (!task) { void server.close().then(() => process.disconnect()); return; }
    process.send({ task, won: expertWins(task.rank, task.seed, task.tactics) });
  });
  process.send({});
}

async function main() {
  const began = Date.now(), pairs = process.argv.includes('--pairs');
  const { server, module } = await load();
  const { APPROVED } = await module('levels/courses/approved.ts');
  const { TACTICS } = await module('sim/tactics.ts');
  const { waveOf, WAVE_COURSES } = await module('progress/daily.ts');
  await server.close();
  const tasks = [];
  if (pairs) {
    for (let i = 0; i < TACTICS.length; i++) for (let j = i + 1; j < TACTICS.length; j++)
      for (let rank = 1; rank <= 7; rank++) for (const [seed] of APPROVED[rank].slice(0, WAVE_COURSES)) tasks.push({ rank, seed, tactics: [TACTICS[i], TACTICS[j]] });
  } else {
    for (let day = Date.UTC(2027, 0, 1); day < Date.UTC(2028, 0, 1); day += 86400000) {
      const date = new Date(day).toISOString().slice(0, 10), w = waveOf(date);
      tasks.push({ date, rank: w.rank, seed: w.seed, tactics: w.tactics });
    }
  }
  const lost = [];
  let at = 0;
  // Low priority and cores to spare: the computer stays usable.
  const workers = Math.max(1, Math.min(8, Math.floor(availableParallelism() / 2)));
  await Promise.all(Array.from({ length: workers }, () => new Promise((resolve, reject) => {
    const child = fork(fileURLToPath(import.meta.url), ['--worker']);
    setPriority(child.pid, 10);
    child.on('message', (m) => {
      if (m.task && !m.won) lost.push(m.task);
      child.send(tasks[at++] ?? null);
    });
    child.on('exit', (code) => (code ? reject(new Error(`worker left with ${code}`)) : resolve()));
  })));
  const by = {};
  for (const t of lost) (by[t.tactics.join('+')] ??= []).push(t.date ?? `${t.rank}/${t.seed}`);
  for (const [pair, where] of Object.entries(by).sort((a, b) => b[1].length - a[1].length)) console.log(`${pair}: ${where.length} lost (${where.slice(0, 6).join(' ')})`);
  console.log(`the expert wins ${tasks.length - lost.length} of ${tasks.length} ${pairs ? 'courses under a pair' : 'days of 2027'}`);
  console.log(`${((Date.now() - began) / 1000).toFixed(0)} s with ${workers} processes`);
  if (lost.length && !pairs) process.exitCode = 1;
}

if (process.argv.includes('--worker')) await worker();
else await main();
