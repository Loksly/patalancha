/**
 * The water slide: the reward run. A straight lane in the rules, however much it bends on screen. No
 * Grime, no shooting and nothing to lose: rings pay, a chain of them pays more, a miss only ends the
 * chain. Pure and fixed step, like the rest of the game.
 */
import { DT, EDGE, LATERAL, SPEED } from './constants';
import { Rng } from './rng';

export const SLIDE_SPEED = SPEED * 2;
/** How near the middle of the flock has to pass: rings are wide, the golden ones are not. */
export const RING = 1.15, GOLD_RING = 0.8;
/** Time in the pool before the run is over. */
export const SPLASH_SECONDS = 2.2;
export const SLIDE_DUCKS = 20;
/** Clear of the divider in a split. */
const DIVIDER = 0.45;

export interface Ring { s: number; x: number; gold: boolean; /** The mouth it is in: -1 left, 1 right, 0 before and after any split. */ side: -1 | 0 | 1 }
export interface Span { s: number; length: number }
export interface Split extends Span { /** Which mouth holds the golden rings. */ gold: -1 | 1 }
export interface Jet extends Span { /** Which way it pushes. */ push: -1 | 1 }
export interface SlideDef {
  seed: number;
  /** Where the pool is met; the jump starts `lip` units in. */
  length: number;
  lip: number;
  rings: Ring[];
  splits: Split[];
  jets: Jet[];
  tubes: Span[];
}

export type SlideEvent =
  | { type: 'ring'; ring: number; chain: number; gold: boolean; /** What the chain multiplies by. */ times: number }
  | { type: 'miss'; ring: number }
  | { type: 'mouth'; side: -1 | 1; gold: boolean }
  | { type: 'jump' }
  | { type: 'splash' };

export interface Slide {
  def: SlideDef;
  phase: 'slide' | 'air' | 'splash' | 'done';
  s: number;
  x: number;
  ticks: number;
  /** Seconds since the pool. */
  wet: number;
  ducks: number;
  pearls: number;
  chain: number;
  best: number;
  caught: number;
  /** Rings that were there to be caught, on the way taken. */
  passed: number;
  next: number;
  sides: (-1 | 1)[];
  /** What happened in the last step. */
  events: SlideEvent[];
}

export const createSlide = (def: SlideDef): Slide => ({
  def, phase: 'slide', s: 0, x: 0, ticks: 0, wet: 0, ducks: SLIDE_DUCKS, pearls: 0, chain: 0, best: 0, caught: 0, passed: 0, next: 0, sides: [], events: [],
});

export const splitAt = (def: SlideDef, s: number): number => def.splits.findIndex((p) => s >= p.s && s < p.s + p.length);
export const jetAt = (def: SlideDef, s: number): Jet | undefined => def.jets.find((j) => s >= j.s && s < j.s + j.length);
export const JET_PUSH = 4.5;

/** Rings of the way taken, out of those passed: what the feathers are paid by. */
export const ringShare = (g: Slide): number => (g.passed ? g.caught / g.passed : 0);

export function stepSlide(g: Slide, targetX: number): void {
  g.events.length = 0;
  if (g.phase === 'done') return;
  g.ticks++;
  if (g.phase === 'splash') {
    if ((g.wet += DT) >= SPLASH_SECONDS) g.phase = 'done';
    return;
  }
  const was = g.s;
  g.s += SLIDE_SPEED * DT;

  let low = -EDGE, high = EDGE;
  const split = splitAt(g.def, g.s);
  if (split >= 0) {
    if (g.sides[split] === undefined) {
      const side = g.x < 0 ? -1 : 1;
      g.sides[split] = side;
      g.events.push({ type: 'mouth', side, gold: g.def.splits[split]!.gold === side });
    }
    if (g.sides[split]! < 0) high = -DIVIDER;
    else low = DIVIDER;
  }
  const want = Math.max(low, Math.min(high, Number.isFinite(targetX) ? targetX : 0));
  const reach = LATERAL * DT;
  g.x += Math.max(-reach, Math.min(reach, want - g.x));
  const jet = jetAt(g.def, g.s);
  if (jet) g.x += jet.push * JET_PUSH * DT;
  g.x = Math.max(low, Math.min(high, g.x));

  const { rings } = g.def;
  while (g.next < rings.length && rings[g.next]!.s <= g.s) {
    const i = g.next++, ring = rings[i]!;
    // The other mouth's rings were never yours to miss.
    if (ring.side && g.sides[splitAt(g.def, ring.s)] !== ring.side) continue;
    g.passed++;
    if (Math.abs(g.x - ring.x) > (ring.gold ? GOLD_RING : RING)) {
      g.chain = 0;
      g.events.push({ type: 'miss', ring: i });
      continue;
    }
    g.caught++;
    // A golden ring is two links of the chain.
    g.chain += ring.gold ? 2 : 1;
    g.best = Math.max(g.best, g.chain);
    const worth = ring.gold ? 4 : 1, grown = Math.min(2, Math.floor((g.chain - 1) / 8));
    g.ducks += worth * (1 + grown);
    // A pearl for every two ducks: they are what skins cost.
    g.pearls = Math.floor((g.ducks - SLIDE_DUCKS) / 2);
    g.events.push({ type: 'ring', ring: i, chain: g.chain, gold: ring.gold, times: 1 + grown });
  }

  if (was < g.def.lip && g.s >= g.def.lip) { g.phase = 'air'; g.events.push({ type: 'jump' }); }
  if (g.s >= g.def.length) {
    g.s = g.def.length;
    g.phase = 'splash';
    g.events.push({ type: 'splash' });
  }
}

export type SlideBot = (g: Slide) => number;

/** The expert steers for the next ring and takes the golden mouth; the clumsy one has whims. */
export function slideBot(kind: 'expert' | 'clumsy', seed = 1): SlideBot {
  const rng = new Rng(seed);
  let x = 0;
  if (kind === 'clumsy') {
    return (g) => {
      if (g.ticks % 50 === 0) x = rng.range(-3.6, 3.6);
      return x;
    };
  }
  return (g) => {
    const split = g.def.splits.findIndex((p) => p.s + p.length > g.s && p.s - g.s < 20);
    const side = split < 0 ? 0 : g.sides[split] ?? g.def.splits[split]!.gold;
    const ring = g.def.rings.slice(g.next).find((r) => !r.side || r.side === side);
    x = ring ? ring.x : 0;
    // Before the mouth, what matters is being on the right side of it.
    if (split >= 0 && g.sides[split] === undefined && g.def.splits[split]!.s - g.s < 6) x = side * Math.max(1, Math.abs(x));
    const jet = jetAt(g.def, g.s);
    // Lean against the jet.
    return jet ? x - jet.push * 0.8 : x;
  };
}
