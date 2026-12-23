/** The crowd: how ducks are counted, merged, split, hurt and arranged. */
import { BODY_RADIUS, DT, EDGE, MAX_DUCKS, TIER_HP } from './constants';
import { Cause, Ev } from './events';
import type { Game } from './state';
import type { RoleId } from './types';

export const ROLES = ['', 'fireman', 'umbrella', 'whistle'] as const;
export const roleIndex = (r: RoleId): number => ROLES.indexOf(r);
export const MERGE_SMALL = 120, MERGE_BIG = 20;
const GOLDEN = 2.399963;

export function roleCount(g: Game, role: number): number {
  const b = g.bodies;
  let n = 0;
  for (let i = 0; i < b.count; i++) if (b.role[i] === role) n++;
  return n;
}

function spawnBody(g: Game, tier: number, hp: number, role = 0): void {
  const f = g.flock, b = g.bodies;
  // Newcomers pop up around the flock and swim into their slot.
  const a = g.rng.next() * Math.PI * 2, r = g.rng.range(0.2, 1) * f.halfW;
  const ox = Math.cos(a) * r, os = Math.sin(a) * r;
  if (b.add(tier, hp, role, ox, os, f.x + ox, f.s + os, g.time) >= 0) f.n += hp;
}

export function addDucks(g: Game, amount: number): number {
  let left = Math.max(0, Math.min(Math.round(amount), MAX_DUCKS - g.flock.n));
  const total = left;
  while (left >= 200) { spawnBody(g, 2, 100); left -= 100; }
  while (left > 40) { spawnBody(g, 1, 10); left -= 10; }
  while (left > 0) { spawnBody(g, 0, 1); left--; }
  merge(g);
  return total;
}

export function addRole(g: Game, role: RoleId, count: number): void {
  const idx = roleIndex(role);
  for (let i = 0; i < count && roleCount(g, idx) < 3 && g.flock.n < MAX_DUCKS; i++) {
    spawnBody(g, 0, 1, idx);
    if (role === 'umbrella') g.flock.shields.push(15);
    if (role === 'fireman') g.flock.firemen.push(1.5);
  }
}

/** Folds ten bodies of `tier` (without a role) into one of the next tier. */
function fold(g: Game, tier: number): boolean {
  const b = g.bodies;
  let hp = 0, taken = 0, ox = 0, os = 0;
  for (let i = b.count - 1; i >= 0 && taken < 10; i--) {
    if (b.tier[i] !== tier || b.role[i]) continue;
    if (hp + b.hp[i]! > TIER_HP[tier + 1]!) continue;
    hp += b.hp[i]!; ox += b.ox[i]!; os += b.os[i]!; taken++;
    b.remove(i);
  }
  if (!taken) return false;
  const x = g.flock.x + ox / taken, s = g.flock.s + os / taken;
  b.add(tier + 1, hp, 0, ox / taken, os / taken, x, s, g.time);
  g.events.push(Ev.Merge, x, s, tier + 1);
  return true;
}

export function countTier(g: Game, tier: number): number {
  const b = g.bodies;
  let n = 0;
  for (let i = 0; i < b.count; i++) if (b.tier[i] === tier && !b.role[i]) n++;
  return n;
}

export function merge(g: Game): void {
  while (countTier(g, 0) > MERGE_SMALL && fold(g, 0));
  while (countTier(g, 1) > MERGE_BIG && fold(g, 1));
}

/** With no small duck left, a big one at half health falls apart into small ones. */
export function split(g: Game): void {
  const b = g.bodies;
  if (countTier(g, 0) > 0) return;
  for (let i = 0; i < b.count; i++) {
    const tier = b.tier[i]!;
    if (!tier || b.hp[i]! > TIER_HP[tier]! / 2) continue;
    const hp = b.hp[i]!, x = b.x[i]!, s = b.s[i]!, ox = b.ox[i]!, os = b.os[i]!;
    b.remove(i);
    for (let k = 0; k < hp; k++) {
      const a = k * GOLDEN, r = 0.18 * Math.sqrt(k);
      b.add(0, 1, 0, ox + Math.cos(a) * r, os + Math.sin(a) * r, x + Math.cos(a) * r, s + Math.sin(a) * r, g.time);
    }
    g.events.push(Ev.Split, x, s, tier);
    return;
  }
}

const floor = (g: Game) => (g.difficulty === 'splash' ? 1 : 0);

/** Takes up to `dmg` hp from body `i`. Returns the damage dealt; a body that dies is removed. */
export function damageBody(g: Game, i: number, dmg: number, cause: Cause): number {
  const b = g.bodies, f = g.flock;
  if (f.invuln > 0 && cause !== Cause.Gate) return 0;
  let d = Math.min(Math.floor(dmg), b.hp[i]!);
  if (d <= 0) return 0;
  if (cause !== Cause.Gate && g.mods.umbrellas && f.shields.length) {
    f.shieldWait = 4;
    for (let k = 0; k < f.shields.length && d > 0; k++) {
      const take = Math.min(f.shields[k]!, d);
      if (take > 0) { f.shields[k]! -= take; d -= take; g.events.push(Ev.Shield, b.x[i]!, b.s[i]!, take); }
    }
    if (d <= 0) return Math.floor(dmg);
  }
  d = Math.min(d, Math.max(0, f.n - floor(g)));
  if (d <= 0) return Math.floor(dmg);
  b.hp[i]! -= d; f.n -= d; f.lost += d;
  if (b.hp[i]! <= 0) {
    const role = b.role[i]!;
    g.events.push(Ev.DuckLost, b.x[i]!, b.s[i]!, b.tier[i]!, cause, role);
    // Not here: the blast would change the lists that whoever is hurting is walking through.
    if (g.mods.kamikaze && cause !== Cause.Gate) g.pops.push(b.x[i]!, b.s[i]!);
    if (role === 2) f.shields.pop();
    if (role === 1) f.firemen.pop();
    b.remove(i);
  } else g.events.push(Ev.Hit, b.x[i]!, b.s[i]!, d, cause, b.id[i]!);
  return d;
}

/** Gates take ducks from the back of the flock, small ones first and specialists last. */
export function removeDucks(g: Game, amount: number): number {
  const b = g.bodies;
  let left = Math.max(0, Math.min(Math.round(amount), g.flock.n - floor(g)));
  const total = left;
  for (const [tier, roles] of [[0, false], [1, false], [2, false], [0, true]] as const) {
    for (let i = b.count - 1; i >= 0 && left > 0; i--) {
      if (i >= b.count || b.tier[i] !== tier || !!b.role[i] !== roles) continue;
      left -= damageBody(g, i, left, Cause.Gate);
    }
  }
  return total - left;
}

const SHAPE = [[0.82, 1.1], [1.56, 0.55], [0.37, 2.2]] as const;

/** Sunflower slots, big ducks in the middle and specialists in the lead, squashed by the formation. */
export function layout(g: Game, snap = false): void {
  const b = g.bodies, f = g.flock;
  let area = 0;
  for (let i = 0; i < b.count; i++) if (!b.role[i]) area += BODY_RADIUS[b.tier[i]!]! ** 2 * 1.12;
  const R = Math.sqrt(area);
  let [kx, ks] = SHAPE[f.formation]!;
  const maxW = f.formation === 1 ? 3.95 : 3.1;
  // A line must read as a line even with a handful of ducks: stretch it, keeping the density.
  if (f.formation === 1 && R > 0 && R * kx < 2.9) { const k = Math.min(1.7, 2.9 / (R * kx)); kx *= k; ks /= k; }
  if (R * kx > maxW) { ks *= (R * kx) / maxW; kx = maxW / R; }
  f.halfW = R * kx + 0.28;
  f.halfD = R * ks + 0.28;
  const slot = g.bodyScratch;
  let acc = 0, k = 0, lead = 0;
  for (let tier = 2; tier >= 0; tier--) {
    for (let i = 0; i < b.count; i++) {
      if (b.tier[i] !== tier || b.role[i]) continue;
      const a = BODY_RADIUS[tier]! ** 2 * 1.12;
      const r = k ? Math.sqrt(acc + a * 0.5) : 0, t = k * GOLDEN;
      slot[i * 2] = Math.cos(t) * r * kx;
      slot[i * 2 + 1] = Math.sin(t) * r * ks;
      acc += a; k++;
    }
  }
  for (let i = 0; i < b.count; i++) {
    if (!b.role[i]) continue;
    const col = lead % 3, row = Math.floor(lead / 3);
    slot[i * 2] = [0, -0.65, 0.65][col]! * (f.formation === 2 ? 0.45 : 1);
    slot[i * 2 + 1] = f.halfD + 0.25 + row * 0.6 - (col ? 0.2 : 0);
    lead++;
  }
  const ease = snap ? 1 : 1 - Math.exp(-DT * 11);
  for (let i = 0; i < b.count; i++) {
    b.ox[i]! += (slot[i * 2]! - b.ox[i]!) * ease;
    b.os[i]! += (slot[i * 2 + 1]! - b.os[i]!) * ease;
  }
}

export function placeBodies(g: Game): void {
  const b = g.bodies, f = g.flock;
  for (let i = 0; i < b.count; i++) {
    const r = BODY_RADIUS[b.tier[i]!]!;
    b.x[i] = Math.max(-EDGE + r * 0.6, Math.min(EDGE - r * 0.6, f.x + b.ox[i]!));
    b.s[i] = f.s + b.os[i]!;
  }
}
