/** The balance invariants of the design, shared by `npm run balance` and the tests. */
import type { Sign } from '../sim/types';
import { createBot, createGame, finalScore, step, DT, type BotKind, type Game, type Level } from '../sim';
import type { Modifiers } from '../sim/modifiers';
import { TACTICS, tacticModifiers, type TacticId } from '../sim/tactics';

export interface Run {
  won: boolean; ducks: number; seconds: number; score: number; reached: number; peak: number;
  /** Most Grime on screen at once. */
  tide: number;
  /** Longest stretch, in seconds, with nothing ahead to shoot, cross or dodge. */
  lull: number;
  /** Where on the channel the longest lull was. */
  lullAt: number;
  /** Most Grime still around when a leap takes off: the phone must not pay for both at once. */
  lip: number;
  /** Ducks lost along the way. */
  losses: number;
  /** Grime that found no room to be born. */
  dropped: number;
}

/** Roughly what the camera shows ahead of the flock. */
const SCREEN = 45;
/** How far ahead something still counts as something to do. */
const BUSY = 30;

function onScreen(g: Game, behind = 5, far = SCREEN): number {
  const e = g.enemies;
  let n = 0;
  for (let i = 0; i < e.high; i++) {
    const ahead = e.s[i]! - g.flock.s;
    if (e.alive[i] && ahead > -behind && ahead < far) n++;
  }
  return n;
}

function busy(g: Game): boolean {
  const s = g.flock.s;
  // A leap is a show in itself, and so is the lip coming up.
  if (g.boss && g.boss.mood !== 'beaten' && g.boss.stop - s < BUSY) return true;
  if (g.air || g.leaps.some((l) => l.from > s && l.from - s < BUSY) || g.forks.some((f) => f.s > s && f.s - s < BUSY)) return true;
  const near = (at: number) => at > s - 1 && at < s + BUSY;
  if (g.baths.some((b) => b.s + b.item.length > s && b.s - s < BUSY)) return true;
  if (g.gates.some((x) => !x.used && !x.passed && near(x.item.s))) return true;
  if (g.blocks.some((x) => x.alive && near(x.s)) || g.hazards.some((x) => near(x.s))) return true;
  if (g.pearls.some((p) => !p.taken && near(p.s))) return true;
  const e = g.enemies;
  for (let i = 0; i < e.high; i++) if (e.alive[i] && near(e.s[i]!)) return true;
  // The finish and its tub are the event at the very end.
  return g.level.length - s < BUSY;
}

export function playLevel(level: Level, kind: BotKind, seed = 1, modifiers?: Modifiers, route?: number): Run {
  const g = createGame(level, { modifiers }), bot = createBot(kind, seed, route);
  let peak = g.flock.n, tide = 0, lull = 0, quiet = 0, lip = 0, lullAt = 0;
  while (g.phase === 'play' && g.ticks < 60 * 240) {
    step(g, bot(g));
    peak = Math.max(peak, g.flock.n);
    const next = g.leaps[g.landed];
    // The last moment before the lip, over everything the view still draws.
    if (next && !g.air && next.from - g.flock.s < 0.5) lip = Math.max(lip, onScreen(g, 12, 80));
    if (g.ticks % 15) continue;
    tide = Math.max(tide, onScreen(g));
    quiet = busy(g) ? 0 : quiet + 15 * DT;
    if (quiet > lull) { lull = quiet; lullAt = g.flock.s; }
  }
  return { won: g.phase === 'won', ducks: g.flock.n, seconds: g.ticks * DT, score: finalScore(g), reached: g.flock.s / level.length, peak, tide, lull, lullAt, lip, losses: g.flock.lost, dropped: g.dropped };
}

/** How many of five random players must win each of the forgiving levels. */
const FORGIVES: Record<number, number> = { 1: 5, 2: 4, 3: 3 };

/** From the kitchen on, somebody playing at random loses or keeps less than this share of the expert's flock. */
export const CLUMSY_FROM = 7, CLUMSY_SHARE = 0.6;
/** The routes worth telling apart: one per way through the forks. */
export const routes = (level: Level): number[] => {
  const ways = level.items.flatMap((i) => (i.t === 'fork' ? [i.paths.length] : []));
  return ways.length ? Array.from({ length: Math.max(...ways) }, (_, i) => i) : [0];
};
/** How far apart the two sides of a fork may leave the expert. */
export const MAX_ROUTE_GAP = 0.35;
/** Most Grime around a take-off. */
export const MAX_LIP_CROWD = 250;
/** From this level on, the third star asks for the brave path, played about this well compared with the expert. */
export const BRAVE_STARS_FROM = 3, BRAVE_SKILL = 0.92;

/** Share of the poorer of the other two paths that the secret one must at least leave. */
const SECRET_FLOOR = 0.95;
/** Random players sent down each side of a fork, and how many wins apart are still a draw. */
const WANDERERS = 24, DRAW = 2;

/** Index of the path of that tone through the level's fork, or -1. */
const toned = (level: Level, tone: Sign['tone']): number => level.items.flatMap((i) => (i.t === 'fork' ? [i.signs.findIndex((s) => s.tone === tone)] : []))[0] ?? -1;

export function report(level: Level, play = playLevel): { line: string; failures: string[] } {
  const experts = routes(level).map((route) => play(level, 'expert', 1, undefined, route));
  const idle = play(level, 'idle');
  const clumsy = [1, 2, 3, 4, 5].map((seed) => play(level, 'clumsy', seed));
  const wins = clumsy.filter((r) => r.won).length;
  const failures: string[] = [], who = `level ${level.id}`;
  // Stars have to be within reach whichever way one goes. The third of the later levels is meant to be worked for.
  const least = Math.min(...experts.map((r) => r.ducks));
  const stars = [Math.round(least * 0.45), Math.round(least * (level.id >= 4 ? 0.92 : 0.8))];
  const brave = level.id >= BRAVE_STARS_FROM ? toned(level, 'brave') : -1;
  if (brave >= 0) {
    const bold = experts[brave]!.ducks, calm = experts[toned(level, 'good')]!.ducks;
    // Out of reach of the calm side, within reach of somebody doing nearly as well as the expert.
    stars[1] = Math.round((calm + bold * BRAVE_SKILL) / 2);
    if (level.stars[1] <= calm) failures.push(`${who}: the calm path already gets the third star (${calm} ducks, ${level.stars[1]} asked)`);
    if (level.stars[1] > bold * BRAVE_SKILL) failures.push(`${who}: the third star (${level.stars[1]}) is out of reach on the brave path (${bold} ducks)`);
  }
  experts.forEach((expert, route) => {
    const name = experts.length > 1 ? `${who}, path ${route + 1}` : who;
    if (!expert.won) failures.push(`${name}: the expert loses (at ${(expert.reached * 100).toFixed(0)} %)`);
    if (expert.won && (expert.seconds < 40 || expert.seconds > (level.boss ? 110 : 75))) failures.push(`${name}: lasts ${expert.seconds.toFixed(0)} s`);
    if (expert.tide < 250) failures.push(`${name}: at most ${expert.tide} Grime on screen`);
    if (expert.lull > 3) failures.push(`${name}: ${expert.lull.toFixed(1)} s with nothing to do`);
    if (expert.lip > MAX_LIP_CROWD) failures.push(`${name}: a leap takes off with ${expert.lip} Grime around`);
  });
  // What the signs promise: the blue side is never the harder one, not even for somebody who plays badly.
  const bold = toned(level, 'brave'), blue = toned(level, 'good'), secret = toned(level, 'secret');
  const won = (route: number): number => Array.from({ length: WANDERERS }, (_, i) => play(level, 'clumsy', i + 1, undefined, route)).filter((r) => r.won).length;
  const wander = bold < 0 ? [] : [blue, bold, ...(secret < 0 ? [] : [secret])].map(won);
  // Not on the last level: the fight evens its two sides out and 24 seeds are mostly luck, so its own suite measures it with 48.
  if (level.id !== 24 && wander.slice(1).some((other) => wander[0]! < other - DRAW)) failures.push(`${who}: the calm path is harder than another (${wander.join(' / ')} random wins, of ${WANDERERS})`);
  // The question mark is never a punishment, and never where the most ducks are.
  if (secret >= 0 && experts.every((r) => r.won)) {
    const mine = experts[secret]!.ducks, others = [experts[blue]!.ducks, experts[bold]!.ducks];
    if (mine < Math.min(...others) * SECRET_FLOOR) failures.push(`${who}: the secret path leaves ${mine} ducks, less than the others (${others.join(' and ')})`);
    if (mine >= Math.max(...others)) failures.push(`${who}: the secret path gives the most ducks (${mine})`);
    if (wander[2]! < wander[0]! - DRAW) failures.push(`${who}: the secret path is a trap (${wander[2]} random wins against ${wander[0]} on the calm one)`);
  }
  const gap = 1 - least / Math.max(1, ...experts.map((r) => r.ducks));
  if (gap >= MAX_ROUTE_GAP) failures.push(`${who}: the paths end ${(gap * 100).toFixed(0)} % apart`);
  if (level.id >= 3 && idle.won) failures.push(`${who}: standing still wins`);
  if (wins < (FORGIVES[level.id] ?? 0)) failures.push(`${who}: only ${wins} of 5 random players win`);
  const best = Math.max(...experts.map((r) => r.ducks));
  const random = clumsy.reduce((n, r) => n + (r.won ? r.ducks : 0), 0) / clumsy.length;
  if (level.id >= CLUMSY_FROM && random >= best * CLUMSY_SHARE) failures.push(`${who}: playing at random keeps ${random.toFixed(0)} ducks on average, ${((random / best) * 100).toFixed(0)} % of the expert's`);
  const hordes = level.items.flatMap((i) => (i.t === 'horde' ? [i] : []));
  const last = hordes.reduce((a, b) => (b.s > a.s ? b : a));
  if (!level.boss && (last.n < 350 || last.n > 700)) failures.push(`${who}: final horde of ${last.n}`);
  if (experts.every((r) => r.won)) level.stars.forEach((s, i) => {
    if (brave >= 0 && i === 1) return;
    if (Math.abs(s - stars[i]!) > Math.max(3, stars[i]! * 0.1)) failures.push(`${who}: stars[${i}] is ${s}, should be about ${stars[i]}`);
  });
  const fmt = (r: Run) => `${r.won ? 'won ' : 'lost'} ${String(r.ducks).padStart(4)} ducks ${r.seconds.toFixed(0).padStart(3)}s ${(r.reached * 100).toFixed(0).padStart(3)}% peak ${r.peak} tide ${r.tide} lull ${r.lull.toFixed(1)} lip ${r.lip} lost ${r.losses}`;
  const line = `L${level.id}  ${experts.map((r, i) => `expert${experts.length > 1 ? i + 1 : ''} ${fmt(r)}`).join('\n    ')} → stars ${stars.join('/')}\n    idle   ${fmt(idle)}\n    clumsy ${wins}/5: ${clumsy.map((r) => (r.won ? `won:${r.ducks}` : `lost@${(r.reached * 100).toFixed(0)}%`)).join(' ')}${wander.length ? `\n    calm path ${wander[0]}/${WANDERERS}, brave path ${wander[1]}/${WANDERERS}${wander.length > 2 ? `, secret ${wander[2]}/${WANDERERS}` : ''}` : ''}`;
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

export function tacticReport(levels: readonly Level[], ids: readonly TacticId[] = TACTICS): { line: string; failures: string[] } {
  const plain = levels.map((level) => playLevel(level, 'expert'));
  const gains = ids.map((id) => [id, tacticGain(levels, id, plain)] as const);
  return {
    line: `tactics (expert's ducks against no tactic): ${gains.map(([id, g]) => `${id} ${g.toFixed(2)}`).join('  ')}`,
    failures: gains.filter(([, g]) => g > MAX_TACTIC_GAIN).map(([id, g]) => `tactic ${id} improves the expert by ${((g - 1) * 100).toFixed(0)} %`),
  };
}
