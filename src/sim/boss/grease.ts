/**
 * Chef Grasa: a pot lid that always covers one half of the channel, a great fork that comes down on the
 * other, puddles of oil that make the flock skid and, from half health, two halves of him that take turns.
 */
import { DT, EDGE } from '../constants';
import { Cause, Ev } from '../events';
import { damageBody } from '../flock';
import type { Game } from '../state';
import { enter, sendGifts } from './moves';
import { DURATIONS, type Boss } from './state';

/** Half the width of the column the fork comes down on. */
export const FORK_HALF = 1.3;
/** Share of the ducks a fork knocks out of its column. */
const FORK_BITE = 0.6;
export const PUDDLE_RADIUS = 1.25;
const PUDDLE_SECONDS = 5;
/** Seconds between turns of the two halves, at least and at most. */
const TURN = [3, 4] as const;
/** How quickly an oiled flock takes up a new course, as a share of its top speed per tick. */
const GRIP = 0.045;

export function greaseRise(g: Game, b: Boss): void {
  b.lid = g.rng.next() < 0.5 ? -1 : 1;
}

export function greaseRage(g: Game, b: Boss): void {
  b.swap = g.rng.range(TURN[0], TURN[1]);
}

/** Puddles dry up, and once split the halves change places on their own clock. */
export function greaseTick(g: Game, b: Boss): void {
  for (let i = b.puddles.length - 1; i >= 0; i--) if ((b.puddles[i]!.time -= DT) <= 0) b.puddles.splice(i, 1);
  if (b.phase !== 2 || b.mood === 'rage' || b.mood === 'dying') return;
  // Not under a falling or a stuck fork: whoever is about to come out bubbles again once it is over.
  if (b.move === 'fork' && (b.mood === 'tell' || b.mood === 'strike' || b.mood === 'open')) {
    b.swap = Math.max(b.swap, DURATIONS.tell);
    return;
  }
  const before = b.swap;
  b.swap -= DT;
  if (before > DURATIONS.tell && b.swap <= DURATIONS.tell) g.events.push(Ev.BossBubble, b.x, g.flock.s, DURATIONS.tell, b.lid);
  if (b.swap > 0) return;
  b.lid = -b.lid;
  b.swap = g.rng.range(TURN[0], TURN[1]);
  g.events.push(Ev.BossTurn, b.x, b.s, b.lid);
}

export function greaseMove(g: Game, b: Boss): void {
  const f = g.flock;
  if (b.move === 'gifts') {
    sendGifts(g, b);
    enter(b, 'rest');
    return;
  }
  if (b.move === 'fork') {
    // Always on the bare side, and as close to the flock as that side allows.
    b.side = -b.lid;
    b.marks = [b.side * Math.max(FORK_HALF, Math.min(EDGE - FORK_HALF, f.x * b.side))];
  } else if (b.move === 'oil') {
    // One under the flock and one beside it, on the side with more room: the other way out stays dry.
    const x = Math.max(-3, Math.min(3, f.x)), dir = x > 0 ? -1 : x < 0 ? 1 : g.rng.next() < 0.5 ? -1 : 1;
    b.marks = [x, x + dir * 2.6];
  } else b.marks = [-b.lid * 2.35];
  enter(b, 'tell');
  g.events.push(Ev.BossTell, b.marks[0]!, f.s, DURATIONS.tell, b.move === 'fork' ? 2 : b.move === 'oil' ? 3 : 4);
}

export function greaseStrike(g: Game, b: Boss): void {
  const f = g.flock;
  g.events.push(Ev.BossStrike, b.marks[0]!, f.s, b.side, b.move === 'fork' ? 2 : b.move === 'oil' ? 3 : 4);
  if (b.move === 'fork') {
    enter(b, 'strike');
    stab(g, b.marks[0]!);
    return;
  }
  if (b.move === 'oil') for (const x of b.marks) b.puddles.push({ x, s: f.s, time: PUDDLE_SECONDS });
  else b.lid = -b.lid;
  enter(b, 'rest');
}

function stab(g: Game, x: number): void {
  const b = g.bodies;
  for (let i = b.count - 1; i >= 0; i--) {
    if (i >= b.count || Math.abs(b.x[i]! - x) >= FORK_HALF) continue;
    if (b.tier[i]) damageBody(g, i, Math.ceil(b.hp[i]! * FORK_BITE), Cause.Boss);
    else if (g.rng.next() < FORK_BITE) damageBody(g, i, 1, Cause.Boss);
  }
}

export const oiled = (g: Game, b: Boss): boolean =>
  b.puddles.some((p) => Math.abs(g.flock.x - p.x) < PUDDLE_RADIUS && Math.abs(g.flock.s - p.s) < PUDDLE_RADIUS);

/** Steering towards `want` with Chef Grasa about: on oil the flock takes up the new course late. */
export function greaseSteer(g: Game, b: Boss, want: number, speed: number): void {
  const f = g.flock, course = Math.max(-speed, Math.min(speed, want - f.x));
  if (oiled(g, b)) b.skid += Math.max(-speed * GRIP, Math.min(speed * GRIP, course - b.skid));
  else b.skid = course;
  f.x = Math.max(-EDGE, Math.min(EDGE, f.x + b.skid));
}

/** Whether something coming from `x` hits the lid. Lowered while the fork is stuck. */
export const covered = (b: Boss, x: number): boolean => b.mood !== 'open' && (x - b.x) * b.lid > 0;

/** Where to send whatever can choose its aim. */
export const aimX = (b: Boss): number => (b.id === 'grease' && b.mood !== 'open' ? b.x - b.lid * 1.3 : b.x);
