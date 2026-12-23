/** The balance invariants of the design, shared by `npm run balance` and the tests. */
import { createBot, createGame, finalScore, step, DT, type BotKind, type Game, type Level } from '../sim';
import type { Modifiers } from '../sim/modifiers';
import { TACTICS, tacticModifiers, type TacticId } from '../sim/tactics';

export interface Run {
  won: boolean; ducks: number; seconds: number; score: number; reached: number; peak: number;
  /** Most Grime on screen at once. */
  tide: number;
  /** Longest stretch, in seconds, with nothing ahead to shoot, cross or dodge. */
  lull: number;
}

/** Roughly what the camera shows ahead of the flock. */
const SCREEN = 45;
/** How far ahead something still counts as something to do. */
const BUSY = 30;

function onScreen(g: Game): number {
  const e = g.enemies;
  let n = 0;
  for (let i = 0; i < e.high; i++) {
    const ahead = e.s[i]! - g.flock.s;
    if (e.alive[i] && ahead > -5 && ahead < SCREEN) n++;
  }
  return n;
}

function busy(g: Game): boolean {
  const s = g.flock.s;
  // A leap is a show in itself, and so is the lip coming up.
  if (g.air || g.leaps.some((l) => l.from > s && l.from - s < BUSY) || g.forks.some((f) => f.s > s && f.s - s < BUSY)) return true;
  const near = (at: number) => at > s - 1 && at < s + BUSY;
  if (g.gates.some((x) => !x.used && !x.passed && near(x.item.s))) return true;
  if (g.blocks.some((x) => x.alive && near(x.s)) || g.hazards.some((x) => near(x.s))) return true;
  if (g.pearls.some((p) => !p.taken && near(p.s))) return true;
  const e = g.enemies;
  for (let i = 0; i < e.high; i++) if (e.alive[i] && near(e.s[i]!)) return true;
  // The finish and its tub are the event at the very end.
  return g.level.length - s < BUSY;
}

export function playLevel(level: Level, kind: BotKind, seed = 1, modifiers?: Modifiers, route = 0): Run {
  const g = createGame(level, { modifiers }), bot = createBot(kind, seed, route);
  let peak = g.flock.n, tide = 0, lull = 0, quiet = 0;
  while (g.phase === 'play' && g.ticks < 60 * 240) {
    step(g, bot(g));
    peak = Math.max(peak, g.flock.n);
    if (g.ticks % 15) continue;
    tide = Math.max(tide, onScreen(g));
    quiet = busy(g) ? 0 : quiet + 15 * DT;
    lull = Math.max(lull, quiet);
  }
  return { won: g.phase === 'won', ducks: g.flock.n, seconds: g.ticks * DT, score: finalScore(g), reached: g.flock.s / level.length, peak, tide, lull };
}

/** How many of five random players must win each of the forgiving levels. */
const FORGIVES: Record<number, number> = { 1: 5, 2: 4, 3: 3 };

/** The routes worth telling apart: one per side of the forks. */
export const routes = (level: Level): number[] => (level.items.some((i) => i.t === 'fork') ? [0, 1] : [0]);
/** How far apart the two sides of a fork may leave the expert. */
export const MAX_ROUTE_GAP = 0.35;

export function report(level: Level, play = playLevel): { line: string; failures: string[] } {
  const experts = routes(level).map((route) => play(level, 'expert', 1, undefined, route));
  const idle = play(level, 'idle');
  const clumsy = [1, 2, 3, 4, 5].map((seed) => play(level, 'clumsy', seed));
  const wins = clumsy.filter((r) => r.won).length;
  const failures: string[] = [], who = `level ${level.id}`;
  // Stars have to be within reach whichever way one goes. The third of the later levels is meant to be worked for.
  const least = Math.min(...experts.map((r) => r.ducks));
  const stars = [Math.round(least * 0.45), Math.round(least * (level.id >= 4 ? 0.92 : 0.8))];
  experts.forEach((expert, route) => {
    const name = experts.length > 1 ? `${who}, path ${route + 1}` : who;
    if (!expert.won) failures.push(`${name}: the expert loses (at ${(expert.reached * 100).toFixed(0)} %)`);
    if (expert.won && (expert.seconds < 40 || expert.seconds > 75)) failures.push(`${name}: lasts ${expert.seconds.toFixed(0)} s`);
    if (expert.tide < 250) failures.push(`${name}: at most ${expert.tide} Grime on screen`);
    if (expert.lull > 3) failures.push(`${name}: ${expert.lull.toFixed(1)} s with nothing to do`);
  });
  const gap = 1 - least / Math.max(1, ...experts.map((r) => r.ducks));
  if (gap >= MAX_ROUTE_GAP) failures.push(`${who}: the paths end ${(gap * 100).toFixed(0)} % apart`);
  if (level.id >= 3 && idle.won) failures.push(`${who}: standing still wins`);
  if (wins < (FORGIVES[level.id] ?? 0)) failures.push(`${who}: only ${wins} of 5 random players win`);
  const hordes = level.items.flatMap((i) => (i.t === 'horde' ? [i] : []));
  const last = hordes.reduce((a, b) => (b.s > a.s ? b : a));
  if (last.n < 350 || last.n > 700) failures.push(`${who}: final horde of ${last.n}`);
  if (experts.every((r) => r.won)) level.stars.forEach((s, i) => {
    if (Math.abs(s - stars[i]!) > Math.max(3, stars[i]! * 0.1)) failures.push(`${who}: stars[${i}] is ${s}, should be about ${stars[i]}`);
  });
  const fmt = (r: Run) => `${r.won ? 'won ' : 'lost'} ${String(r.ducks).padStart(4)} ducks ${r.seconds.toFixed(0).padStart(3)}s ${(r.reached * 100).toFixed(0).padStart(3)}% peak ${r.peak} tide ${r.tide} lull ${r.lull.toFixed(1)}`;
  const line = `L${level.id}  ${experts.map((r, i) => `expert${experts.length > 1 ? i + 1 : ''} ${fmt(r)}`).join('\n    ')} → stars ${stars.join('/')}\n    idle   ${fmt(idle)}\n    clumsy ${wins}/5: ${clumsy.map((r) => (r.won ? `won:${r.ducks}` : `lost@${(r.reached * 100).toFixed(0)}%`)).join(' ')}`;
  return { line, failures };
}

/** No tactic may be the obvious pick: the most one can improve the expert's flock, on average. */
export const MAX_TACTIC_GAIN = 1.35;

/** Ducks the expert finishes with under one tactic, relative to none, averaged over `levels`. */
export function tacticGain(levels: readonly Level[], id: TacticId, plain: readonly Run[]): number {
  let sum = 0;
  levels.forEach((level, i) => { sum += playLevel(level, 'expert', 1, tacticModifiers([id])).ducks / Math.max(1, plain[i]!.ducks); });
  return sum / levels.length;
}

export function tacticReport(levels: readonly Level[]): { line: string; failures: string[] } {
  const plain = levels.map((level) => playLevel(level, 'expert'));
  const gains = TACTICS.map((id) => [id, tacticGain(levels, id, plain)] as const);
  return {
    line: `tactics (expert's ducks against no tactic): ${gains.map(([id, g]) => `${id} ${g.toFixed(2)}`).join('  ')}`,
    failures: gains.filter(([, g]) => g > MAX_TACTIC_GAIN).map(([id, g]) => `tactic ${id} improves the expert by ${((g - 1) * 100).toFixed(0)} %`),
  };
}
