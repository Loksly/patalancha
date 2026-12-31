/** Leaps and forks: the two ways a level stops being a straight line. */
import { DT, SPEED } from './constants';
import { hitEnemy } from './combat';
import { Cause, Ev } from './events';
import { LEAP_LOAD } from './spans';
import { materialise, pathSeeds, type Game } from './state';
import { K_BRUTE } from './pools';
import type { ForkItem } from './types';

/** Radius cleared by the water crown of a landing. */
export const LANDING_RADIUS = 4;
/** How far before the islet it starts to push, and how close to the middle it cares. */
const PUSH_FROM = 7, ISLET = 1.6;
/** With three ways there are two islets, this far to each side of the middle, and each smaller. */
export const ISLETS3 = 1.35;
const ISLET3 = 0.9;

/** Which way of a fork somebody at `x` would take. */
export function wayAt(fork: ForkItem, x: number): number {
  if (fork.paths.length === 3) return x < -ISLETS3 ? 0 : x > ISLETS3 ? 2 : 1;
  return x < 0 ? 0 : Math.min(fork.paths.length - 1, 1);
}

/** A fork is decided by where the middle of the flock swims past its islet. */
export function updateForks(g: Game): void {
  const fork = g.forks[g.choices.length];
  if (!fork) return;
  const f = g.flock, ahead = fork.s - f.s;
  if (ahead > PUSH_FROM) return;
  if (ahead > 0) {
    // The islet noses a flock heading straight at it off to whichever side it leans to, more firmly the closer it gets.
    const near = 1 - ahead / PUSH_FROM;
    if (fork.paths.length === 3) {
      for (const at of [-ISLETS3, ISLETS3]) if (Math.abs(f.x - at) < ISLET3 * near) f.x = at + (f.x >= at ? ISLET3 : -ISLET3) * near;
      return;
    }
    const room = ISLET * near;
    if (Math.abs(f.x) < room) f.x = f.x >= 0 ? room : -room;
    return;
  }
  choosePath(g, fork, wayAt(fork, f.x));
}

function choosePath(g: Game, fork: ForkItem, path: number): void {
  const index = g.choices.length;
  g.choices.push(path);
  const items = fork.paths[path] ?? [];
  for (const [item, seed] of pathSeeds(g.level.seed, index, path, items)) g.seeds.set(item, seed);
  for (const item of [...items].sort((a, b) => a.s - b.s)) materialise(g, item);
  // What has not spawned yet must stay in the order it will be met.
  const waiting = g.pending.splice(g.cursor).sort((a, b) => a.s - b.s);
  g.pending.push(...waiting);
  g.leaps.sort((a, b) => a.from - b.from);
  g.events.push(Ev.Fork, g.flock.x, fork.s, path, 0, index);
}

/** Takes off when the flock reaches the lip. Whatever was left behind stays there. */
export function updateLeaps(g: Game): void {
  const leap = g.leaps[g.landed];
  if (!leap || g.air || g.flock.s < leap.from) return;
  g.air = leap;
  g.load = LEAP_LOAD[leap.item.kind];
  const e = g.enemies;
  for (let i = 0; i < e.high; i++) {
    if (!e.alive[i] || e.s[i]! >= leap.to) continue;
    e.remove(i);
    const k = g.brutes.indexOf(i);
    if (k >= 0) g.brutes.splice(k, 1);
  }
  g.bullets.alive.fill(0);
  g.toys.alive.fill(0);
  g.wave = 0;
  g.flock.blocked = false;
  g.events.push(Ev.Leap, g.flock.x, leap.from, leap.to - leap.from, g.load > 0 ? 1 : 0, g.landed);
}

export function land(g: Game): void {
  const f = g.flock, e = g.enemies;
  g.air = null;
  g.landed++;
  f.invuln = Math.max(f.invuln, 0.8);
  g.events.push(Ev.Land, f.x, f.s, LANDING_RADIUS, 0, g.landed - 1);
  for (let i = 0; i < e.high; i++) {
    if (!e.alive[i] || e.kind[i] === K_BRUTE || e.door[i]! >= 0) continue;
    const dx = e.x[i]! - f.x, ds = e.s[i]! - f.s, d = Math.hypot(dx, ds);
    if (d > LANDING_RADIUS) continue;
    e.kx[i]! += (dx / (d + 0.2)) * 7;
    e.ks[i]! += (ds / (d + 0.2)) * 7;
    hitEnemy(g, i, e.hp[i]!, Cause.Landing);
  }
}

/** Nothing swims into the gap the flock is flying over. */
export function holdAtShore(g: Game): void {
  if (!g.air) return;
  const e = g.enemies, shore = g.air.to + 0.3, step = SPEED * DT;
  for (let i = 0; i < e.high; i++) if (e.alive[i] && e.s[i]! < shore) e.s[i] = Math.min(shore, e.s[i]! + step);
}
