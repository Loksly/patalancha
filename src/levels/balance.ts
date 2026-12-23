/** The balance invariants of the design, shared by `npm run balance` and the tests. */
import { createBot, createGame, finalScore, step, DT, type BotKind, type Level } from '../sim';

export interface Run { won: boolean; ducks: number; seconds: number; score: number; reached: number; peak: number }

export function playLevel(level: Level, kind: BotKind, seed = 1): Run {
  const g = createGame(level), bot = createBot(kind, seed);
  let peak = g.flock.n;
  while (g.phase === 'play' && g.ticks < 60 * 240) {
    step(g, bot(g));
    peak = Math.max(peak, g.flock.n);
  }
  return { won: g.phase === 'won', ducks: g.flock.n, seconds: g.ticks * DT, score: finalScore(g), reached: g.flock.s / level.length, peak };
}

export function report(level: Level, play = playLevel): { line: string; failures: string[] } {
  const expert = play(level, 'expert'), idle = play(level, 'idle');
  const clumsy = [1, 2, 3, 4, 5].map((seed) => play(level, 'clumsy', seed));
  const stars = [Math.round(expert.ducks * 0.45), Math.round(expert.ducks * 0.8)];
  const failures: string[] = [], who = `level ${level.id}`;
  if (!expert.won) failures.push(`${who}: the expert loses (at ${(expert.reached * 100).toFixed(0)} %)`);
  if (level.id >= 3 && idle.won) failures.push(`${who}: standing still wins`);
  if (expert.won && (expert.seconds < 40 || expert.seconds > 75)) failures.push(`${who}: lasts ${expert.seconds.toFixed(0)} s`);
  if (expert.won) level.stars.forEach((s, i) => {
    if (Math.abs(s - stars[i]!) > Math.max(3, stars[i]! * 0.1)) failures.push(`${who}: stars[${i}] is ${s}, should be about ${stars[i]}`);
  });
  const fmt = (r: Run) => `${r.won ? 'won ' : 'lost'} ${String(r.ducks).padStart(4)} ducks ${r.seconds.toFixed(0).padStart(3)}s ${(r.reached * 100).toFixed(0).padStart(3)}% peak ${r.peak}`;
  const line = `L${level.id}  expert ${fmt(expert)} → stars ${stars.join('/')}\n    idle   ${fmt(idle)}\n    clumsy ${clumsy.map((r) => (r.won ? `won:${r.ducks}` : `lost@${(r.reached * 100).toFixed(0)}%`)).join(' ')}`;
  return { line, failures };
}
