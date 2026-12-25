/**
 * Pelukraken: a tangle of hair that fights with its plaits. Each one comes down on a lane, stays stuck
 * there and can be undone, which hurts far more than shooting the head; a ball of yarn tangles the flock,
 * and from half health the plaits come two at a time.
 */
import { gainCharge } from '../combat';
import { DT, EDGE } from '../constants';
import { Cause, Ev } from '../events';
import { damageBody } from '../flock';
import { spawnGrime } from '../grime';
import { K_FLUFF } from '../pools';
import type { Game } from '../state';
import { hordeLayout } from '../world';
import { enter, sendGifts } from './moves';
import { DURATIONS, type Boss, type Braid } from './state';

/** Half the width of the lane a plait comes down on. */
export const BRAID_HALF = 1.5;
/** How far ahead of the flock a stuck plait begins. */
export const BRAID_AHEAD = 4;
/** The two lanes of plaits that fall at once leave a corridor this far to each side of the middle. */
const CORRIDOR = 1.4;
/** Share of the ducks a plait knocks out of its lane. */
const BRAID_BITE = 0.72, BIG_BITE = 0.72;
/** What a plait takes to undo, and what undoing it takes off the head, as shares of the head's health. */
const BRAID_HP = 0.019;
export const BRAID_COST = 0.12;
/** Seconds a plait stays stuck; splash has all the time it needs. */
export const BRAID_SECONDS = 2.5, SPLASH_SECONDS = 4;
export const YARN_RADIUS = 2.2;
/** Seconds a ball of yarn holds the flock, unless it shakes it off by changing formation. */
export const TANGLE_SECONDS = 2;
/** A tangled flock's share of its sideways speed and of its fire. */
export const TANGLE_SPEED = 1 / 3, TANGLE_FIRE = 0.6;
/** A flock smaller than this gets bigger gifts. Not in storm. */
const SMALL_FLOCK = 150, GIFT_HELP = 40, GIFT_STINT = -20, GIFT_FADE = 6, GIFT_LEAST = -20;
/** Loose tufts that come off him with the gifts, per step of mess. */
const TUFTS = 110;
/** A plait undone musses him as much as this many seconds of fighting; a step of mess is this many. */
const CUT_WORTH = 3, MESS_EVERY = 12;
export const MESS_STEPS = 3;
/** How dishevelled he is, 0 to `MESS_STEPS`. The less hair in order, the less it cushions the head. */
export const mess = (b: Boss): number => Math.min(MESS_STEPS, Math.floor((b.fought + b.cut * CUT_WORTH) / MESS_EVERY));
/** Share of a blow that gets through to the head. */
export const headShare = (b: Boss): number => 0.5 + (0.5 * mess(b)) / MESS_STEPS;

/** Seconds he spends preening between one move and the next. */
export const preen = (b: Boss): number => 3.6 - 0.75 * mess(b);

export function hairRage(b: Boss): void {
  b.braids.length = 0;
}

export function hairTick(g: Game, b: Boss): void {
  if (b.mood !== 'waiting' && b.mood !== 'entering' && b.mood !== 'dying') musses(g, b, () => { b.fought += DT; });
  if (b.tangled > 0) b.tangled -= DT;
  for (const p of b.braids) p.age += DT;
}

/** Where a lane centred on `x` can be. */
const lane = (x: number): number => Math.max(BRAID_HALF - EDGE, Math.min(EDGE - BRAID_HALF, x));

export function hairMove(g: Game, b: Boss): void {
  const f = g.flock;
  if (b.move === 'gifts') {
    sendGifts(g, b, (g.difficulty === 'splash' ? GIFT_STINT : Math.max(GIFT_LEAST, GIFT_STINT - GIFT_FADE * mess(b))) + (f.n < SMALL_FLOCK && g.difficulty !== 'storm' ? GIFT_HELP : 0));
    if (mess(b)) shed(g, b, TUFTS * mess(b));
    enter(b, 'rest');
    return;
  }
  // `side` counts what is still owed of one-after-the-other.
  b.side = b.move === 'seq' ? 1 : 0;
  if (b.move === 'both') b.marks = [-CORRIDOR - BRAID_HALF, CORRIDOR + BRAID_HALF];
  else b.marks = [b.move === 'tangle' ? f.x : lane(f.x)];
  warn(g, b);
}

/** Tufts of loose hair swim off his head at the flock: Pelusas, as quick as ever. */
function shed(g: Game, b: Boss, n: number): void {
  hordeLayout({ t: 'horde', s: b.s - 1, x: 0, w: 7.5, n, kind: 'fluff' }, 1, g.rng, (_kind, x, at, phase) => {
    const i = spawnGrime(g, K_FLUFF, x, at, phase, -1);
    if (i >= 0) g.enemies.awake[i] = 1;
  });
}

function warn(g: Game, b: Boss): void {
  enter(b, 'tell');
  for (const x of b.marks) g.events.push(Ev.BossTell, x, g.flock.s, DURATIONS.tell, b.move === 'tangle' ? 6 : 5);
}

export function hairStrike(g: Game, b: Boss): void {
  const f = g.flock;
  for (const x of b.marks) g.events.push(Ev.BossStrike, x, f.s, 0, b.move === 'tangle' ? 6 : 5);
  if (b.move === 'tangle') {
    if (Math.abs(f.x - b.marks[0]!) < YARN_RADIUS) {
      b.tangled = TANGLE_SECONDS;
      g.events.push(Ev.Tangle, f.x, f.s);
    }
    enter(b, 'idle');
    return;
  }
  enter(b, 'strike');
  const hp = Math.max(1, Math.round(b.max * BRAID_HP));
  for (const x of b.marks) {
    crush(g, x);
    b.braids.push({ x, hp, max: hp, age: 0 });
  }
}

/** The plaits are down. One after another means a second, where the flock has fled to; then they wait. */
export function hairAfter(g: Game, b: Boss): void {
  if (b.mood === 'strike') {
    if (b.time < DURATIONS.strike) return;
    if (b.side) {
      b.side = 0;
      const x = lane(g.flock.x);
      b.marks = [x];
      enter(b, 'tell');
      g.events.push(Ev.BossTell, x, g.flock.s, DURATIONS.tell, 5);
      return;
    }
    enter(b, 'open');
    g.events.push(Ev.BossOpen, b.x, b.s);
    return;
  }
  if (b.braids.length && b.time < (g.difficulty === 'splash' ? SPLASH_SECONDS : BRAID_SECONDS)) return;
  for (const p of b.braids) g.events.push(Ev.BraidBack, p.x, g.flock.s);
  b.braids.length = 0;
  enter(b, 'idle');
}

function crush(g: Game, x: number): void {
  const b = g.bodies;
  for (let i = b.count - 1; i >= 0; i--) {
    if (i >= b.count || Math.abs(b.x[i]! - x) >= BRAID_HALF) continue;
    if (b.tier[i]) damageBody(g, i, Math.ceil(b.hp[i]! * BIG_BITE), Cause.Boss);
    else if (g.rng.next() < BRAID_BITE) damageBody(g, i, 1, Cause.Boss);
  }
}

/** The stuck plait that something coming up the channel at `x` runs into. */
export const braidAt = (b: Boss, x: number): Braid | undefined => b.braids.find((p) => Math.abs(x - p.x) < BRAID_HALF);

export function hurtBraid(g: Game, b: Boss, p: Braid, damage: number, cause: Cause): void {
  p.hp -= damage;
  g.events.push(Ev.BossHit, p.x, g.flock.s + BRAID_AHEAD, Math.min(damage, damage + p.hp), 0, cause);
  if (p.hp > 0) return;
  b.braids.splice(b.braids.indexOf(p), 1);
  musses(g, b, () => { b.cut++; });
  const removed = Math.min(b.hp, Math.round(b.max * BRAID_COST));
  b.hp -= removed;
  b.flash = 1;
  g.score += removed * 4 * g.combo;
  gainCharge(g, removed * 0.15);
  g.events.push(Ev.Braid, p.x, g.flock.s + BRAID_AHEAD, removed);
}

/** Tells whoever is watching when something leaves him a step more dishevelled. */
function musses(g: Game, b: Boss, how: () => void): void {
  const was = mess(b);
  how();
  if (mess(b) > was) g.events.push(Ev.Mess, b.x, b.s, mess(b));
}

/** Changing formation shakes the yarn off. */
export function shake(g: Game, b: Boss): void {
  b.tangled = 0;
  g.events.push(Ev.Shake, g.flock.x, g.flock.s);
}
