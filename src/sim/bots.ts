/** Automatic players for balancing and demos. They only see what a player sees. */
import { DT, GUNK_PER_DUCK, SPEED, TIER_HP } from './constants';
import { aimX } from './boss/grease';
import { FLOOD_HALF, flooding, JUNK_HALF } from './boss/clog';
import { BATH_CAP } from './jacuzzi';
import { enemyRadius } from './combat';
import { K_BRUTE, K_CRUST, K_GUNK, KIND_HP } from './pools';
import { Rng } from './rng';
import { avalancheNeed, type Game } from './state';
import { LINE, FILE, WEDGE, type Formation, type Input } from './types';
import { gateResult } from './world';
import { WEAPON_SECONDS, type WeaponId } from './weapons/state';

export type BotKind = 'expert' | 'clumsy' | 'idle';
export type Bot = (g: Game) => Input;

/** Where to swim to take path `route` of a fork with `ways` of them. */
const mouth = (route: number | undefined, ways: number): number => (ways === 3 ? [-2.6, 0, 2.6][route ?? 0]! : route ? 2.2 : -2.2);

/** `route` is the path taken at every fork. Without one, the expert goes left and the clumsy one wherever it happens to be. */
export function createBot(kind: BotKind, seed = 1, route?: number): Bot {
  const rng = new Rng(seed);
  const input: Input = { x: 0, formation: -1, avalanche: false };
  if (kind === 'idle') return () => input;
  if (kind === 'clumsy') {
    return (g) => {
      input.formation = -1;
      input.avalanche = false;
      // A new whim every second and a half or so, blind to what lies ahead.
      if (g.ticks % 90 === 0) input.x = (rng.next() < 0.5 ? -1 : 1) * rng.range(0.6, 3.2);
      if (g.ticks % 240 === 0 && rng.next() < 0.4) input.formation = rng.int(3) as Formation;
      if (rng.next() < 0.004) input.avalanche = true;
      clumsyChef(g, input, rng);
      clumsyHair(g, input, rng);
      clumsyClog(g, input, rng);
      const fork = route === undefined ? undefined : g.forks[g.choices.length];
      if (fork && fork.s - g.flock.s < 24) input.x = mouth(route, fork.paths.length);
      return input;
    };
  }
  return (g) => {
    input.formation = -1;
    input.avalanche = false;
    if (g.ticks % 6 !== 0) return input;
    let best = g.flock.x, bestScore = -Infinity;
    for (let x = -3.4; x <= 3.41; x += 0.4) {
      const score = rate(g, x) - Math.abs(x - g.flock.x) * 0.6 - Math.abs(x - input.x) * 0.4;
      if (score > bestScore) { bestScore = score; best = x; }
    }
    const fork = g.forks[g.choices.length];
    input.x = fork && fork.s - g.flock.s < 24 ? mouth(route, fork.paths.length) : best;
    // A sweep drawn on the water: nothing matters more than being on the other side.
    const boss = g.boss;
    if (boss && boss.move === 'chain' && (boss.mood === 'tell' || (boss.mood === 'strike' && boss.time < 0.1))) input.x = -boss.side * 3.6;
    input.formation = pickFormation(g);
    // Out of the fork's column, to the side the lid covers.
    const fork2 = forkComing(boss);
    if (fork2) input.x = boss!.lid * 3.6;
    // Narrow is what gets a big flock clear of a sweep.
    if (boss && boss.move === 'chain' && boss.mood === 'tell' && g.flock.halfW > 2.4) input.formation = FILE;
    if (fork2 && g.flock.halfW > 1.8) input.formation = FILE;
    if (boss?.id === 'hairkraken') minuet(g, input);
    input.avalanche = wantsAvalanche(g);
    if (boss?.id === 'clog') tango(g, input);
    return input;
  };
}

/** A few steps to one side of a lane or a shadow at `x`, whichever side has the room. */
const clear = (x: number): number => Math.max(-3.6, Math.min(3.6, x > 0 ? x - 3.4 : x + 3.4));

/** Pelukraken: out of the way of what is coming down, then straight back to undo it. */
function minuet(g: Game, input: Input): void {
  const b = g.boss!, f = g.flock;
  if (b.mood === 'tell' || (b.mood === 'strike' && b.time < 0.1)) {
    // Two at once leave the middle free, in file.
    if (b.move === 'both') { input.x = 0; input.formation = FILE; }
    else {
      input.x = clear(b.marks[b.marks.length - 1]!);
      // A wide flock does not get clear of a lane: narrow does.
      if (f.halfW > 1.6) input.formation = FILE;
    }
  } else if (b.braids.length) {
    // The one nearest to coming undone.
    const p = b.braids.reduce((a, q) => (q.hp < a.hp ? q : a));
    input.x = p.x;
    input.formation = FILE;
  }
  if (b.tangled > 0) input.formation = f.formation === WEDGE ? LINE : WEDGE;
}

/** El Gran Atasco: into the gap, its things back at it, round its stream, and the wave as soon as it holds on. */
function tango(g: Game, input: Input): void {
  const b = g.boss!, f = g.flock;
  if (b.mood === 'waiting' || b.mood === 'beaten') return;
  if (b.mood === 'cling') {
    input.avalanche = true;
    input.x = 0;
  } else if (b.move === 'charge' && (b.mood === 'tell' || (b.mood === 'strike' && b.time < 0.1))) {
    input.x = b.marks[0]!;
    input.formation = FILE;
  } else if (b.junk.length) {
    // The one nearest to going back; a can that is nearly upon the flock with plenty left is given its lane.
    const j = b.junk.reduce((a, q) => (q.hp < a.hp ? q : a));
    const due = j.kind === 'can' && j.s - f.s < 4 && j.hp > j.max * 0.35;
    input.x = due ? clear(j.x) : j.x;
    if (j.kind !== 'sock') input.formation = FILE;
  } else {
    const lane = flooding(b);
    // Beside the stream, where the mouth can still be reached.
    if (lane !== undefined) input.x = lane === 0 ? (f.x < 0 ? -FLOOD_HALF - 1 : FLOOD_HALF + 1) : lane - Math.sign(lane) * (FLOOD_HALF + 1);
  }
}

/** Somebody playing at random still sees things that size, and a shadow over the whole channel. */
function clumsyClog(g: Game, input: Input, rng: Rng): void {
  const b = g.boss;
  if (!b || b.id !== 'clog' || b.mood === 'waiting' || b.mood === 'beaten') return;
  if (g.ticks % 90 === 0 && rng.next() < 0.6) input.x = rng.range(-1.5, 1.5);
  if (b.mood === 'tell' && b.move === 'charge' && b.time >= 0.5 && b.time < 0.5 + DT && rng.next() < 0.5) {
    input.x = b.marks[0]!;
    input.formation = FILE;
  }
  const j = b.junk[0];
  if (j && j.age >= 0.8 && j.age < 0.8 + DT && rng.next() < 0.5) input.x = j.x + rng.range(-0.5, 0.5) * JUNK_HALF[j.kind];
}

/** Somebody playing at random still sees plaits that size: gets out of the way half the time, and goes back for some. */
function clumsyHair(g: Game, input: Input, rng: Rng): void {
  const b = g.boss;
  if (!b || b.id !== 'hairkraken' || b.mood === 'waiting' || b.mood === 'beaten') return;
  if (g.ticks % 90 === 0 && rng.next() < 0.6) input.x = rng.range(-1.5, 1.5);
  if (b.mood === 'tell' && b.time >= 0.4 && b.time < 0.4 + DT && rng.next() < 0.5) {
    input.x = b.move === 'both' ? 0 : clear(b.marks[b.marks.length - 1]!);
    if (b.move === 'both') input.formation = FILE;
  }
  if (b.mood === 'open' && b.time >= 0.5 && b.time < 0.5 + DT && b.braids.length && rng.next() < 0.5) input.x = b.braids[0]!.x;
}

const forkComing = (b: Game['boss']): boolean => !!b && b.move === 'fork' && (b.mood === 'tell' || (b.mood === 'strike' && b.time < 0.1));

/** Somebody playing at random still sees a lid and a fork as big as those, only not always and not at once. */
function clumsyChef(g: Game, input: Input, rng: Rng): void {
  const b = g.boss;
  if (!b || b.id !== 'grease' || b.mood === 'waiting' || b.mood === 'beaten') return;
  if (g.ticks % 90 === 0 && rng.next() < 0.6) input.x = -b.lid * rng.range(0.6, 3.2);
  if (b.move === 'fork' && b.mood === 'tell' && b.time >= 0.4 && b.time < 0.4 + DT && rng.next() < 0.5) {
    input.x = b.lid * 3.4;
    input.formation = FILE;
  }
}

/** How good it is to swim towards `x`, in ducks, looking 25 u ahead. */
function rate(g: Game, x: number): number {
  const f = g.flock, e = g.enemies, n = Math.max(1, f.n);
  let score = 0;
  const seenPairs: number[] = [];
  // Only the next few gates matter; a nearer choice is a more certain one.
  const boss = g.boss;
  if (boss && boss.mood !== 'waiting' && boss.mood !== 'beaten') {
    // Behind a lid nothing counts: aim at the bare side.
    const off = Math.abs(x - aimX(boss));
    score += off < 1.2 ? (boss.mood === 'open' ? 22 : 7) : off < 2.4 ? 3 : 0;
  }
  for (const gate of g.gates) {
    const ahead = gate.s - f.s;
    if (gate.used || ahead < 0 || ahead > 25) continue;
    const eta = ahead / (gate.drift || SPEED), m = gate.item.move;
    const gx = m ? gate.item.x + Math.sin(((g.time + eta) * Math.PI * 2) / m.period) * m.amp : gate.x;
    const inside = Math.abs(x - gx) <= gate.item.w / 2 - 0.3;
    if (!inside) continue;
    const c = gate.item.charge;
    const value = c ? Math.min(c.max, gate.value + (ahead > 4 ? (Math.min(n, 60) * 1.2 * Math.min(2, (ahead - 2) / SPEED)) / c.per : 0)) : gate.value;
    const op = gate.item.op;
    let gain = op.k === 'weapon' ? weaponWorth(g, op.weapon, gate.s) : op.k === 'upgrade' || op.k === 'role' ? Math.max(8, n * 0.25) : gateResult(op, value, n) - n;
    // Feeding a charge gate pays off even while it is still red.
    if (c && ahead > 8) gain = Math.max(gain, Math.min(value, c.max) * 0.5);
    const weight = 1 - ahead / 60;
    score += gain * weight * (gate.item.pair !== undefined && seenPairs.includes(gate.item.pair) ? 0.3 : 1);
    if (gate.item.pair !== undefined) seenPairs.push(gate.item.pair);
  }
  // A soak is worth a good gate, more with a wounded patosaurio.
  for (const bath of g.baths) {
    const left = (bath.s + bath.item.length - f.s) / bath.item.length;
    if (left <= 0 || bath.s - f.s > 25 || Math.abs(x - bath.x) > bath.item.w / 2 - 0.6) continue;
    let wounds = 0;
    for (let i = 0; i < g.bodies.count; i++) if (g.bodies.tier[i]) wounds += TIER_HP[1] - g.bodies.hp[i]!;
    score += (Math.min(BATH_CAP - bath.gained, n * 0.22) + wounds * 0.5) * Math.min(1, left) * (1 - Math.max(0, bath.s - f.s) / 60);
  }
  const half = Math.min(f.halfW, 2.2);
  for (const b of g.blocks) {
    const ahead = b.s - f.s;
    if (!b.alive || ahead < 0 || ahead > 18) continue;
    const off = Math.abs(b.x - x);
    if (b.type === 'bomb') {
      // Shoot it from afar, never touch it.
      if (off < half + 0.9 && ahead < 6) score -= n * 0.3 + 6;
      else if (off < 0.9 + half * 0.5 && ahead > 7) score += 6;
    } else if (b.type === 'box' && off < 1.2 && ahead > 3) score += 8;
    else if (b.type === 'soap' && off < 1.2 + half * 0.5 && ahead < 8) score -= 3;
  }
  for (const h of g.hazards) {
    const ahead = h.s - f.s;
    if (ahead < -2 || ahead > 14) continue;
    const reach = (h.type === 'drain' ? 2.2 : h.r + 0.3) + Math.min(f.halfW, 1.6);
    const off = Math.abs(h.x - x);
    if (off < reach) score -= (1 - off / reach) * (n * 0.5 + 10) * (1 - Math.max(0, ahead) / 20);
  }
  let threat = 0, prey = 0;
  for (let i = 0; i < e.high; i++) {
    if (!e.alive[i] || e.door[i]! >= 0) continue;
    const ahead = e.s[i]! - f.s;
    if (ahead < -1 || ahead > 24) continue;
    const off = Math.abs(e.x[i]! - x);
    if (e.kind[i] === K_BRUTE) {
      const r = enemyRadius(g, i);
      const killable = e.hp[i]! < n * 2.2;
      // Stay lined up to shoot a brute that can be beaten, dodge one that cannot.
      if (off < r + half * 0.5) score += killable ? 30 : -(n + 40) * (1 - Math.max(0, ahead - 4) / 30);
      continue;
    }
    if (off < half + 0.3 && ahead < 7) threat += e.kind[i] === K_GUNK ? 1 / GUNK_PER_DUCK : KIND_HP[e.kind[i]!]!;
    else if (off < 1.6 && ahead >= 7) prey++;
  }
  // Shooting a horde from range is good; meeting it head on costs ducks.
  score += Math.min(prey, 40) * 0.12 - threat * (n > 30 ? 0.15 : 0.6);
  for (const p of g.pearls) {
    const ahead = p.s - f.s;
    if (!p.taken && ahead > 0 && ahead < 12 && Math.abs(p.x - x) < half) score += 0.25;
  }
  return score;
}

/** What a toy is worth picking up, by what waits in the twelve seconds after its gate. */
function weaponWorth(g: Game, weapon: WeaponId, at: number): number {
  const n = Math.max(1, g.flock.n), e = g.enemies, far = at + SPEED * WEAPON_SECONDS;
  let brutes = g.boss && g.boss.stop < far + 10 ? 2 : 0, crusts = 0, small = 0;
  for (let i = 0; i < e.high; i++) {
    if (!e.alive[i] || e.s[i]! < at || e.s[i]! > far) continue;
    if (e.kind[i] === K_BRUTE) brutes++;
    else if (e.kind[i] === K_CRUST) crusts++;
    else small++;
  }
  for (let k = g.cursor; k < g.pending.length; k++) {
    const item = g.pending[k]!;
    if (item.s < at || item.s > far) continue;
    if (item.t === 'brute') brutes++;
    else if (item.t === 'horde') item.kind === 'crust' ? (crusts += item.n) : (small += item.n);
  }
  const fit: Record<WeaponId, number> = {
    hose: brutes ? 1 : 0.4, torpedo: brutes ? 1 : 0.4, balloons: small > 300 && !brutes ? 0.9 : 0.6,
    soap: small > 300 && !brutes ? 1 : 0.5, bubbles: crusts > 30 ? 1 : 0.5, dryer: 0.4,
  };
  // The one already carried comes back stronger.
  return (8 + n * 0.3) * (fit[weapon] + (g.weapon.id === weapon ? 0.3 : 0));
}

function pickFormation(g: Game): Formation {
  const f = g.flock;
  for (const h of g.hazards) if (h.s - f.s > -2 && h.s - f.s < 10) return FILE;
  // In file the whole flock fits in a jacuzzi.
  for (const bath of g.baths) if (bath.s - f.s < 6 && bath.s + bath.item.length > f.s && Math.abs(f.x - bath.x) < bath.item.w / 2) return FILE;
  let near = 0, spread = 0;
  const e = g.enemies;
  for (let i = 0; i < e.high; i++) {
    const ahead = e.s[i]! - f.s;
    if (!e.alive[i] || e.door[i]! >= 0 || e.kind[i] === K_BRUTE || ahead < 0 || ahead > 16) continue;
    near++;
    if (Math.abs(e.x[i]! - f.x) > 2) spread++;
  }
  return near > 25 && spread > near * 0.3 && f.n > 15 ? LINE : WEDGE;
}

function wantsAvalanche(g: Game): boolean {
  if (g.charge < avalancheNeed(g)) return false;
  const e = g.enemies;
  let weight = 0;
  for (let i = 0; i < e.high; i++) {
    const ahead = e.s[i]! - g.flock.s;
    if (!e.alive[i] || e.door[i]! >= 0 || ahead < 0 || ahead > 20) continue;
    weight += e.kind[i] === K_BRUTE ? (ahead < 12 ? 40 : 0) : Math.min(30, e.hp[i]!);
  }
  return weight > Math.min(45, 10 + g.flock.n * 0.5);
}
