/** The crowd: how ducks are counted, merged, split, hurt and arranged. */
import { BODY_RADIUS, DT, EDGE, FIRE_PERIOD, MAX_DUCKS, MERGE_AT, MERGE_SECONDS, TIER_HP } from './constants';
import { edgeAt } from './narrow';
import { Cause, Ev } from './events';
import type { Game } from './state';
import type { RoleId } from './types';

export const ROLES = ['', 'fireman', 'umbrella', 'whistle'] as const;
export const roleIndex = (r: RoleId): number => ROLES.indexOf(r);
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
  const total = left, here = ducklings(g);
  let wounds = 0;
  for (let i = 0; i < g.bodies.count; i++) if (g.bodies.tier[i]) wounds += TIER_HP[1] - g.bodies.hp[i]!;
  // A big gate hatches patosaurios outright rather than hundreds of bodies, once the wounded are seen to.
  while (left >= TIER_HP[1] && here + left - wounds >= MERGE_AT) {
    spawnBody(g, 1, TIER_HP[1]);
    born(g, g.flock.x, g.flock.s);
    left -= TIER_HP[1];
  }
  while (left > 0) { spawnBody(g, 0, 1); left--; }
  merge(g);
  return total;
}

/** How many of a kind a flock can carry: two fireducks already light up the channel. */
const MOST: Record<RoleId, number> = { fireman: 2, umbrella: 3, whistle: 3 };

export function addRole(g: Game, role: RoleId, count: number): void {
  const idx = roleIndex(role);
  for (let i = 0; i < count && roleCount(g, idx) < MOST[role] && g.flock.n < MAX_DUCKS; i++) {
    spawnBody(g, 0, 1, idx);
    if (role === 'umbrella') g.flock.shields.push(15);
    // A second one throws between the throws of the first.
    if (role === 'fireman') g.flock.firemen.push(g.flock.firemen.length ? g.flock.firemen[0]! + FIRE_PERIOD / 2 : FIRE_PERIOD / 2);
  }
}

export function countTier(g: Game, tier: number): number {
  const b = g.bodies;
  let n = 0;
  for (let i = 0; i < b.count; i++) if (b.tier[i] === tier && !b.role[i]) n++;
  return n;
}

/** All the ducklings, specialists included: the number that sets off a merge. */
const ducklings = (g: Game): number => {
  const b = g.bodies;
  let n = 0;
  for (let i = 0; i < b.count; i++) if (!b.tier[i]) n++;
  return n;
};

/** The highest slot holding a plain duckling, or -1. Removing it moves the fewest bodies around. */
function lastDuckling(g: Game): number {
  const b = g.bodies;
  for (let i = b.count - 1; i >= 0; i--) if (!b.tier[i] && !b.role[i]) return i;
  return -1;
}

function born(g: Game, x: number, s: number): void {
  g.flock.invuln = Math.max(g.flock.invuln, MERGE_SECONDS);
  g.events.push(Ev.Merge, x, s, 1);
}

/** A wounded patosaurio is topped up first, so that a hundred on screen keeps meaning a hundred. */
function feed(g: Game): boolean {
  const b = g.bodies;
  for (let i = 0; i < b.count; i++) {
    if (!b.tier[i] || b.hp[i]! >= TIER_HP[1]) continue;
    const id = b.id[i]!;
    let room = Math.min(TIER_HP[1] - b.hp[i]!, ducklings(g) - (MERGE_AT - TIER_HP[1])), taken = 0;
    while (room-- > 0) {
      const j = lastDuckling(g);
      if (j < 0) break;
      b.remove(j);
      taken++;
    }
    // Removing bodies may have moved it.
    for (let k = 0; k < b.count; k++) if (b.id[k] === id) b.hp[k]! += taken;
    return taken > 0;
  }
  return false;
}

/** A hundred ducklings melt into one patosaurio where they were. */
function fold(g: Game): void {
  const b = g.bodies;
  let ox = 0, os = 0, taken = 0;
  while (taken < TIER_HP[1]) {
    const i = lastDuckling(g);
    if (i < 0) break;
    ox += b.ox[i]!; os += b.os[i]!; taken++;
    b.remove(i);
  }
  ox /= taken || 1;
  os /= taken || 1;
  const x = g.flock.x + ox, s = g.flock.s + os;
  if (b.add(1, taken, 0, ox, os, x, s, g.time) >= 0) born(g, x, s);
}

export function merge(g: Game): void {
  while (ducklings(g) >= MERGE_AT) if (!feed(g)) fold(g);
}

/** With no duckling left, a patosaurio at half health falls apart into them. */
export function split(g: Game): void {
  const b = g.bodies;
  if (countTier(g, 0) > 0) return;
  for (let i = 0; i < b.count; i++) {
    if (!b.tier[i] || b.hp[i]! > TIER_HP[1] / 2) continue;
    const hp = b.hp[i]!, x = b.x[i]!, s = b.s[i]!, ox = b.ox[i]!, os = b.os[i]!;
    b.remove(i);
    for (let k = 0; k < hp; k++) {
      const a = k * GOLDEN, r = 0.18 * Math.sqrt(k);
      b.add(0, 1, 0, ox + Math.cos(a) * r, os + Math.sin(a) * r, x + Math.cos(a) * r, s + Math.sin(a) * r, g.time);
    }
    g.events.push(Ev.Split, x, s, 1);
    return;
  }
}

const floor = (g: Game) => (g.difficulty === 'splash' ? 1 : 0);

/** Takes up to `dmg` hp from body `i`. Returns the damage dealt; a body that dies is removed. */
export function damageBody(g: Game, i: number, dmg: number, cause: Cause): number {
  // The float keeps the lifeguard out of harm's way: while there are ducklings, one of them takes it.
  if (g.bodies.role[i] === 3 && cause !== Cause.Gate) { const other = lastDuckling(g); if (other >= 0) i = other; }
  const b = g.bodies, f = g.flock;
  if (f.invuln > 0 && cause !== Cause.Gate) return 0;
  let d = Math.min(Math.floor(dmg), b.hp[i]!);
  if (d <= 0) return 0;
  // Loose knocks take ducklings first, however big whoever got knocked.
  if (b.tier[i] && (cause === Cause.Contact || cause === Cause.Brush || cause === Cause.Drain)) {
    const id = b.id[i]!;
    let done = 0;
    while (done < d) {
      const j = lastDuckling(g);
      if (j < 0) break;
      const took = damageBody(g, j, 1, cause);
      if (!took) break;
      done += took;
    }
    if (done >= d) return done;
    for (i = 0; i < b.count && b.id[i] !== id; i++);
    if (i >= b.count) return done;
    return done + hurt(g, i, d - done, cause, Math.floor(dmg) - done);
  }
  return hurt(g, i, d, cause, Math.floor(dmg));
}

/** Umbrellas first, then the body itself. `asked` is what counts as dealt when something soaks it up. */
function hurt(g: Game, i: number, d: number, cause: Cause, asked: number): number {
  const b = g.bodies, f = g.flock;
  if (cause !== Cause.Gate && g.mods.umbrellas && f.shields.length) {
    f.shieldWait = 4;
    for (let k = 0; k < f.shields.length && d > 0; k++) {
      const take = Math.min(f.shields[k]!, d);
      if (take > 0) { f.shields[k]! -= take; d -= take; g.events.push(Ev.Shield, b.x[i]!, b.s[i]!, take); }
    }
    if (d <= 0) return asked;
  }
  d = Math.min(d, Math.max(0, f.n - floor(g)));
  if (d <= 0) return asked;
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

/** Gates take ducks from the back of the flock, ducklings first and specialists last. */
export function removeDucks(g: Game, amount: number): number {
  const b = g.bodies;
  let left = Math.max(0, Math.min(Math.round(amount), g.flock.n - floor(g)));
  const total = left;
  for (const [tier, roles] of [[0, false], [1, false], [0, true]] as const) {
    for (let i = b.count - 1; i >= 0 && left > 0; i--) {
      if (i >= b.count || b.tier[i] !== tier || !!b.role[i] !== roles) continue;
      left -= damageBody(g, i, left, Cause.Gate);
    }
  }
  return total - left;
}

const SHAPE = [[0.82, 1.1], [1.56, 0.55], [0.37, 2.2]] as const;
const BIG = BODY_RADIUS[1];

/** Where patosaurio `k` of `n` stands, before ducklings are put around them: in file, abreast or bunched. */
function bigSlot(formation: number, k: number, n: number): [number, number] {
  if (formation === 2) return [0, ((n - 1) / 2 - k) * BIG * 1.85];
  if (formation === 1) {
    const rows = Math.ceil(n / 3), row = Math.floor(k / 3), abreast = Math.min(3, n - row * 3);
    return [(k % 3 - (abreast - 1) / 2) * BIG * 1.95, ((rows - 1) / 2 - row) * BIG * 1.85];
  }
  if (n === 1) return [0, 0];
  if (n === 2) return [(k ? 1 : -1) * BIG * 0.95, 0];
  // A crowd of them huddles closer the bigger it gets, or the channel could not hold it.
  const r = 1.55 * Math.sqrt(k + 0.5) * Math.min(1, Math.sqrt(10 / n)), t = k * GOLDEN;
  return [Math.cos(t) * r, Math.sin(t) * r];
}

/** Patosaurios in the middle, ducklings in sunflower slots around them and specialists in the lead. */
export function layout(g: Game, snap = false): void {
  const b = g.bodies, f = g.flock, file = f.formation === 2;
  let small = 0, bigs = 0;
  for (let i = 0; i < b.count; i++) if (!b.role[i]) { if (b.tier[i]) bigs++; else small++; }
  const own = small * BODY_RADIUS[0] ** 2 * 1.12;
  // In file the ducklings trail behind the patosaurios, so theirs is the only room that counts.
  const core = file ? 0 : Math.min(bigs, 10) * BIG ** 2 * 0.95;
  const R = Math.sqrt(own + core);
  let [kx, ks] = SHAPE[f.formation]!;
  const maxW = f.formation === 1 ? 3.95 : 3.1;
  // A line must read as a line even with a handful of ducks: stretch it, keeping the density.
  if (f.formation === 1 && R > 0 && R * kx < 2.9) { const k = Math.min(1.7, 2.9 / (R * kx)); kx *= k; ks /= k; }
  if (R * kx > maxW) { ks *= (R * kx) / maxW; kx = maxW / R; }
  f.halfW = R * kx + 0.28;
  f.halfD = R * ks + 0.28;
  const slot = g.bodyScratch;
  // How far the column of patosaurios and the ducklings behind it are shifted apart.
  let ahead = 0, behind = 0;
  if (file && bigs) {
    const column = (bigs - 1) * BIG * 1.85 + BIG * 2, tail = small ? R * ks : 0;
    ahead = tail;
    behind = -column / 2;
    f.halfD = tail + column / 2 + 0.28;
  }
  let big = 0;
  for (let i = 0; i < b.count; i++) {
    if (!b.tier[i] || b.role[i]) continue;
    const [x, s] = bigSlot(f.formation, big++, bigs);
    slot[i * 2] = x;
    slot[i * 2 + 1] = s + ahead;
    f.halfW = Math.max(f.halfW, Math.abs(x) + BIG);
    f.halfD = Math.max(f.halfD, Math.abs(s + ahead) + BIG);
  }
  let acc = core, k = 0, lead = 0;
  const clear = BIG + 0.15;
  for (let i = 0; i < b.count; i++) {
    if (b.tier[i] || b.role[i]) continue;
    const a = BODY_RADIUS[0] ** 2 * 1.12;
    const r = k || core ? Math.sqrt(acc + a * 0.5) : 0, t = k * GOLDEN;
    let x = Math.cos(t) * r * kx, s = Math.sin(t) * r * ks + behind;
    // Nobody stands inside a patosaurio: whoever would is nudged out to its flank.
    if (!file) for (let j = 0, m = 0; bigs && j < b.count && m < bigs; j++) {
      if (!b.tier[j]) continue;
      m++;
      const dx = x - slot[j * 2]!, ds = s - slot[j * 2 + 1]!, d = Math.hypot(dx, ds);
      if (d >= clear) continue;
      x = slot[j * 2]! + (d > 0.01 ? dx / d : Math.cos(t)) * clear;
      s = slot[j * 2 + 1]! + (d > 0.01 ? ds / d : Math.sin(t)) * clear;
    }
    slot[i * 2] = x;
    slot[i * 2 + 1] = s;
    acc += a; k++;
  }
  for (let i = 0; i < b.count; i++) {
    if (!b.role[i]) continue;
    const col = lead % 3, row = Math.floor(lead / 3);
    slot[i * 2] = [0, -0.65, 0.65][col]! * (file ? 0.45 : 1);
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
    b.s[i] = f.s + b.os[i]!;
    const edge = g.narrows.length ? edgeAt(g.narrows, b.s[i]!) : EDGE;
    b.x[i] = Math.max(-edge + r * 0.6, Math.min(edge - r * 0.6, f.x + b.ox[i]!));
  }
}
