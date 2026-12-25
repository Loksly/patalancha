/** The things in the channel: spawning, gates, solid blocks, hazards, pearls and specialists. */
import { BODY_RADIUS, DT, EDGE, FIRE_PERIOD, FIRE_REACH, HOMING_AT, LOB_DAMAGE, LOB_FLIGHT, LOB_RADIUS, SPAWN_AHEAD, WAKE_AT, WHISTLE_EVERY, WHISTLE_PUSH, WHISTLE_REACH, WHISTLE_SPLIT, WHISTLE_CROWD } from './constants';
import { detonate, enemyRadius, explode } from './combat';
import { Cause, Ev } from './events';
import { spawnGrime } from './grime';
import { addDucks, addRole, damageBody, removeDucks, roleCount } from './flock';
import { K_BRUTE, K_FLUFF, KIND_SPEED, KINDS } from './pools';
import { DIFFICULTY, type Game, type Gate, type Horde } from './state';
import { Rng } from './rng';
import type { HordeItem, Op, UpgradeId } from './types';
import { pickWeapon } from './weapons';
import { edgeAt } from './narrow';

/** Spacing of a horde: across and along. */
const HORDE_GAP = 0.57, HORDE_ROW = 0.55;

export function spawn(g: Game): void {
  const e = g.enemies, scale = DIFFICULTY[g.difficulty].grime * g.mods.grimeHp;
  while (g.cursor < g.pending.length && g.pending[g.cursor]!.s - g.flock.s < SPAWN_AHEAD) {
    const item = g.pending[g.cursor++]!;
    if (item.t === 'brute') {
      const i = e.spawn(K_BRUTE, item.x, item.s, Math.round(item.hp * scale * g.mods.bigLife), 0, -1);
      if (i >= 0) { g.brutes.push(i); e.hold[i] = item.hold ? 1 : 0; }
      else g.dropped++;
    } else if (item.t === 'horde') spawnHorde(g, item, scale);
  }
}

function spawnHorde(g: Game, item: HordeItem, scale: number): void {
  const horde: Horde = { item, spawned: true, open: !item.door };
  const door = item.door ? g.hordes.length : -1;
  g.hordes.push(horde);
  const seed = g.seeds.get(item);
  hordeLayout(item, scale, seed === undefined ? g.rng : new Rng(seed), (kind, x, s, phase) => {
    const edge = edgeAt(g.narrows, s);
    spawnGrime(g, kind, Math.max(-edge, Math.min(edge, x)), s, phase, door);
  });
}

/** Where each member of a horde goes. Shared with the view, which shows paths before they exist. */
export function hordeLayout(item: HordeItem, scale: number, rng: Rng, put: (kind: number, x: number, s: number, phase: number) => void): void {
  const n = Math.round(item.n * scale);
  const cols = Math.max(1, Math.round(item.w / HORDE_GAP));
  const step = item.w / cols;
  const weights = Object.entries(item.mix ?? {}) as [(typeof KINDS)[number], number][];
  const twist = rng.next() * 6.28;
  for (let i = 0; i < n; i++) {
    let kind = KINDS.indexOf(item.kind), r = rng.next();
    for (const [name, w] of weights) {
      if (r < w) { kind = KINDS.indexOf(name); break; }
      r -= w;
    }
    // A crowd, not a parade: staggered rows, heavy jitter and a front that bulges and lags.
    const row = Math.floor(i / cols);
    const x = item.x - item.w / 2 + ((i % cols) + 0.25 + (row % 2) * 0.5) * step + rng.range(-0.26, 0.26);
    const bulge = Math.sin(x * 1.9 + twist) * 0.8 + Math.sin(x * 4.3 - twist * 2) * 0.35;
    const s = Math.max(item.s - (item.door ? 0.3 : 1.2), item.s + row * HORDE_ROW + bulge + rng.range(-0.34, 0.34));
    put(kind, Math.max(-EDGE, Math.min(EDGE, x)), s, rng.next() * Math.PI * 2);
  }
}

export function openDoors(g: Game): void {
  const e = g.enemies;
  for (let h = 0; h < g.hordes.length; h++) {
    const horde = g.hordes[h]!, door = horde.item.door;
    if (!door || horde.open || g.flock.s < door.openAt) continue;
    horde.open = true;
    for (let i = 0; i < e.high; i++) if (e.door[i] === h) e.door[i] = -1;
    g.events.push(Ev.DoorOpen, horde.item.x, horde.item.s - 0.8, horde.item.w, 0, h);
  }
}

export function moveEnemies(g: Game): void {
  const e = g.enemies, f = g.flock;
  const whistles = roleCount(g, 3), slow = [1, 0.75, 0.6, 0.5][whistles]!;
  // How much Grime the whistle can hear, and how near the nearest of it is.
  let heard = 0, nearest = Infinity;
  for (let i = 0; i < e.high; i++) {
    if (!e.alive[i]) continue;
    e.px[i] = e.x[i]!; e.ps[i] = e.s[i]!;
    if (e.flash[i]! > 0) e.flash[i] = Math.max(0, e.flash[i]! - DT * 7);
    const ahead = e.s[i]! - f.s;
    if (ahead < -14) {
      e.remove(i);
      const k = g.brutes.indexOf(i);
      if (k >= 0) g.brutes.splice(k, 1);
      continue;
    }
    if (e.door[i]! >= 0) continue;
    if (!e.awake[i]) {
      if (ahead >= WAKE_AT) continue;
      e.awake[i] = 1;
      if (e.kind[i] === K_BRUTE) g.events.push(Ev.Wake, e.x[i]!, e.s[i]!, e.hp[i]!);
    }
    const kind = e.kind[i]!, brute = kind === K_BRUTE;
    let speed = brute ? 1.2 + 1.2 * (1 - e.hp[i]! / e.max[i]!) : KIND_SPEED[kind]!;
    if (whistles) {
      const d = Math.hypot(e.x[i]! - f.x, ahead);
      if (d < WHISTLE_REACH) { speed *= slow; if (!brute) { heard++; nearest = Math.min(nearest, d); } }
    }
    if (e.slow[i]! > 0) { e.slow[i]! -= DT; speed *= 0.5; }
    let dx = 0;
    if (ahead < HOMING_AT && ahead > -1 && !e.hold[i]) {
      // Each one aims at its own spot in the flock, so a horde spreads instead of forming a queue.
      const aim = f.x + (brute ? 0 : Math.sin(e.phase[i]! * 3.7) * f.halfW * 0.8);
      dx = Math.max(-1, Math.min(1, aim - e.x[i]!)) * (brute ? 1.1 : speed * 0.75);
    }
    if (kind === K_FLUFF) dx += Math.cos(g.time * 5.5 + e.phase[i]!) * 3.2;
    let ds = -speed;
    // A brute holds its ground against the flock instead of swimming through it.
    if (brute && ahead > 0 && ahead < enemyRadius(g, i) + f.halfD * 0.8 && Math.abs(e.x[i]! - f.x) < enemyRadius(g, i) + f.halfW * 0.6) ds = 0;
    const edge = g.narrows.length ? edgeAt(g.narrows, e.s[i]!) : EDGE;
    e.x[i] = Math.max(-edge, Math.min(edge, e.x[i]! + (dx + e.kx[i]!) * DT));
    e.s[i] = e.s[i]! + (ds + e.ks[i]!) * DT;
    e.kx[i]! *= 0.9; e.ks[i]! *= 0.9;
  }
  f.blast -= DT;
  // It waits for a crowd worth blowing at, or for one about to touch.
  if (f.blast <= 0 && (heard >= WHISTLE_CROWD || nearest < WHISTLE_REACH / 2)) {
    f.blast = WHISTLE_EVERY;
    // The blast parts the Grime down the middle, so there is a way through.
    for (let i = 0; i < e.high; i++) {
      if (!e.alive[i] || e.kind[i] === K_BRUTE || e.door[i]! >= 0 || Math.hypot(e.x[i]! - f.x, e.s[i]! - f.s) >= WHISTLE_REACH) continue;
      e.kx[i]! += e.x[i]! < f.x ? -WHISTLE_SPLIT : WHISTLE_SPLIT;
      e.ks[i]! += WHISTLE_PUSH;
    }
    g.events.push(Ev.Whistle, f.x, f.s, whistles);
  }
}

export function moveGates(g: Game): void {
  for (const gate of g.gates) {
    if (gate.drift) gate.s -= gate.drift * DT;
    const m = gate.item.move;
    if (m && !gate.used) gate.x = gate.item.x + Math.sin((g.time * Math.PI * 2) / m.period) * m.amp;
  }
}

/** What a gate would do to a flock of `n` ducks. Shared with the bots. */
export function gateResult(op: Op, value: number, n: number, addBonusPer = 0, mulPenaltyPer = 0): number {
  switch (op.k) {
    case 'add': return Math.max(0, n + value + (value > 0 && addBonusPer ? Math.floor(n / addBonusPer) : 0));
    case 'mul': return Math.min(9999, n * value - (mulPenaltyPer ? Math.floor(n / mulPenaltyPer) : 0));
    case 'div': return Math.ceil(n / value);
    default: return n;
  }
}

function upgrade(g: Game, up: UpgradeId): void {
  const f = g.flock;
  if (up === 'rate') f.rate *= 1.2;
  else if (up === 'range') f.range *= 1.2;
  else if (up === 'damage') f.damage++;
  else f.pierce++;
  g.events.push(Ev.Upgrade, f.x, f.s, 0, ['rate', 'range', 'damage', 'pierce'].indexOf(up));
}

function applyGate(g: Game, gate: Gate, index: number): void {
  const op = gate.item.op, f = g.flock, before = f.n;
  if (op.k === 'upgrade') upgrade(g, op.up);
  else if (op.k === 'role') {
    addRole(g, op.role, 1);
    g.events.push(Ev.Role, f.x, f.s, 0, ['fireman', 'umbrella', 'whistle'].indexOf(op.role));
  } else if (op.k === 'weapon') pickWeapon(g, op.weapon);
  else {
    const after = gateResult(op, gate.value, f.n, g.mods.addBonusPer, g.mods.mulPenaltyPer);
    if (after > f.n) addDucks(g, after - f.n);
    else removeDucks(g, f.n - after);
  }
  const delta = f.n - before;
  const good = op.k === 'upgrade' || op.k === 'role' || op.k === 'weapon' || delta >= 0;
  if (good) g.score += 50;
  g.events.push(Ev.Gate, gate.x, gate.s, delta, good ? 1 : 0, index);
}

export function crossGates(g: Game): void {
  const f = g.flock;
  for (let i = 0; i < g.gates.length; i++) {
    const gate = g.gates[i]!;
    if (gate.passed || f.s < gate.s) continue;
    gate.passed = true;
    if (gate.used || Math.abs(f.x - gate.x) > gate.item.w / 2) continue;
    gate.used = true;
    const pair = gate.item.pair;
    if (pair !== undefined) for (const other of g.gates) if (other.item.pair === pair) other.used = true;
    applyGate(g, gate, i);
  }
}

export function updateBlocks(g: Game): void {
  const b = g.bodies, f = g.flock;
  for (let index = 0; index < g.blocks.length; index++) {
    const block = g.blocks[index]!;
    if (!block.alive) continue;
    if (block.fuse > 0) {
      block.fuse -= DT;
      if (block.fuse <= 0) { block.hp = 0; detonate(g, block); }
      continue;
    }
    const ahead = block.s - f.s;
    if (ahead < -f.halfD - 3 || ahead > f.halfD + 4) continue;
    const hw = block.type === 'soap' ? 1.15 : 0.85;
    if (block.type === 'bomb') {
      for (let i = 0; i < b.count; i++) {
        if (Math.hypot(b.x[i]! - block.x, b.s[i]! - block.s) > 0.85 + BODY_RADIUS[b.tier[i]!]!) continue;
        detonate(g, block);
        break;
      }
      continue;
    }
    // Solid: the flock parts around it.
    if (ahead > 0 && ahead < f.halfD + 3 && Math.abs(f.x - block.x) < hw + 0.3) {
      const side = f.x >= block.x ? 1 : -1;
      f.x += (Math.abs(block.x + side * (hw + 0.3)) < EDGE ? side : -side) * 4 * DT;
    }
    for (let i = 0; i < b.count; i++) {
      const r = BODY_RADIUS[b.tier[i]!]!, dx = b.x[i]! - block.x;
      if (Math.abs(b.s[i]! - block.s) > 0.6 + r || Math.abs(dx) > hw + r) continue;
      let side = dx >= 0 ? 1 : -1;
      if (Math.abs(block.x + side * (hw + r)) > EDGE) side = -side;
      const x = block.x + side * (hw + r);
      b.ox[i] = b.ox[i]! + x - b.x[i]!;
      b.x[i] = x;
    }
  }
}

/** How far an eddy drags the flock off where it is steered, how fast it takes hold and how fast it lets go. */
const SWEEP = 2.4, SWEEP_GRAB = 9, SWEEP_EASE = 1.4;

export function updateHazards(g: Game): void {
  const b = g.bodies, f = g.flock;
  for (let i = 0; i < b.count; i++) if (b.guard[i]! > 0) b.guard[i]! -= DT;
  f.sweep -= Math.sign(f.sweep) * Math.min(Math.abs(f.sweep), SWEEP_EASE * DT);
  for (const h of g.hazards) {
    const ahead = h.s - f.s;
    if (h.wait > 0) h.wait -= DT;
    if (Math.abs(ahead) > f.halfD + 5) continue;
    if (h.type === 'drain') {
      const d = Math.hypot(f.x - h.x, ahead);
      if (d < h.r) f.x += Math.sign(h.x - f.x) * Math.min(Math.abs(h.x - f.x), (1 - d / h.r) * 4 * g.mods.hazard * DT);
      const spin = h.item.spin;
      // Only the rim drags: dead centre is just a drain, and well clear of it nothing happens.
      if (spin && d > h.r * 0.5 && d < h.r * 1.3) f.sweep = Math.max(-SWEEP, Math.min(SWEEP, f.sweep + spin * SWEEP_GRAB * DT));
    }
    for (let i = b.count - 1; i >= 0; i--) {
      if (i >= b.count) continue;
      const dx = h.x - b.x[i]!, ds = h.s - b.s[i]!, d = Math.hypot(dx, ds), r = BODY_RADIUS[b.tier[i]!]!;
      if (h.type === 'drain') {
        if (d >= h.r) continue;
        const pull = (1 - d / h.r) * 6 * g.mods.hazard * DT;
        b.ox[i]! += (dx / (d + 0.1)) * pull;
        b.os[i]! += (ds / (d + 0.1)) * pull;
        // The core swallows one duck at a time, so brushing past costs a few and lingering costs many.
        if (d >= 0.7 + r * 0.3 || h.wait > 0) continue;
        h.wait = 0.11 / g.mods.hazard;
        damageBody(g, i, b.tier[i] ? 5 : 1, Cause.Drain);
      } else {
        if (d >= h.r + r * 0.6 || b.guard[i]! > 0) continue;
        b.guard[i] = 0.1 / g.mods.hazard;
        damageBody(g, i, 1, Cause.Brush);
      }
    }
  }
}

export function collectPearls(g: Game): void {
  const f = g.flock, extra = g.mods.pearlRadius;
  const rx = f.halfW + 0.35 + extra, rs = f.halfD + 0.35 + extra;
  for (const p of g.pearls) {
    if (p.taken) continue;
    const dx = (p.x - f.x) / rx, ds = (p.s - f.s) / rs;
    if (dx * dx + ds * ds > 1) continue;
    p.taken = true;
    g.pearlCount++;
    g.events.push(Ev.Pearl, p.x, p.s, 1);
  }
}

export function openBox(g: Game, index: number): void {
  const block = g.blocks[index]!, prize = block.item.prize;
  if (!prize) return;
  if (prize.t === 'ducks') {
    const got = addDucks(g, prize.n);
    g.events.push(Ev.DuckGain, block.x, block.s, got);
  } else if (prize.t === 'pearls') {
    g.pearlCount += prize.n;
    g.events.push(Ev.Pearl, block.x, block.s, prize.n);
  } else if (prize.t === 'weapon') pickWeapon(g, prize.weapon);
  else upgrade(g, prize.up);
}

export function specialists(g: Game): void {
  const f = g.flock, e = g.enemies;
  if (f.shields.length) {
    if (f.shieldWait > 0) f.shieldWait -= DT;
    else for (let k = 0; k < f.shields.length; k++) f.shields[k] = 15;
  }
  for (let k = 0; k < f.firemen.length; k++) {
    if ((f.firemen[k]! -= DT) > 0) continue;
    // Aim at the densest clump in range, sampling to stay cheap.
    let best = -1, bestScore = 0, seen = 0;
    for (let i = 0; i < e.high; i++) {
      const ahead = e.s[i]! - f.s;
      if (!e.alive[i] || e.door[i]! >= 0 || ahead < 2 || ahead > FIRE_REACH) continue;
      if (e.kind[i] !== K_BRUTE && seen++ % 4) continue;
      const n = g.grid.query(e.x[i]!, e.s[i]!, 1.5, 1.5, g.scratch) + (e.kind[i] === K_BRUTE ? 12 : 0);
      if (n > bestScore) { bestScore = n; best = i; }
    }
    if (best < 0) { f.firemen[k] = 0.3; continue; }
    f.firemen[k] = FIRE_PERIOD;
    throwLob(g, k, best);
  }
}

/** From the head of the `k`th fireduck to where the clump will be when it lands. */
function throwLob(g: Game, k: number, target: number): void {
  const b = g.bodies, e = g.enemies;
  let from = -1;
  for (let i = 0, seen = 0; i < b.count && from < 0; i++) if (b.role[i] === 1 && seen++ === k) from = i;
  if (from < 0) return;
  const kind = e.kind[target]!;
  const lead = e.awake[target] ? (kind === K_BRUTE ? 1.2 : KIND_SPEED[kind]!) * LOB_FLIGHT : 0;
  g.lobs.push({ x0: b.x[from]!, s0: b.s[from]!, x: e.x[target]!, s: e.s[target]! - lead, t: 0 });
  g.events.push(Ev.Lob, b.x[from]!, b.s[from]!, 0, 0, b.id[from]!);
}

export function updateLobs(g: Game): void {
  for (let i = g.lobs.length - 1; i >= 0; i--) {
    const lob = g.lobs[i]!;
    if ((lob.t += DT) < LOB_FLIGHT) continue;
    g.lobs.splice(i, 1);
    explode(g, lob.x, lob.s, LOB_RADIUS, LOB_DAMAGE, 0);
  }
}
