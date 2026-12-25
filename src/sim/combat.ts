/** Everything that hurts: droplets, blasts, the foam wave and the touch of the Grime. */
import {
  AVALANCHE_DAMAGE, AVALANCHE_REACH, AVALANCHE_SPEED, BODY_RADIUS, BOMB_DAMAGE, BOMB_RADIUS, BULLET_SPEED,
  DT, EDGE, GUNK_PER_DUCK,
} from './constants';
import { Cause, Ev } from './events';
import { bossInWay, hitBoss } from './boss/hit';
import { BOSS_RADIUS } from './boss/state';
import { damageBody } from './flock';
import { spawnGrime } from './grime';
import { inAnyBath } from './jacuzzi';
import { K_BRUTE, K_CRUST, K_GUNK, K_MOLD, KIND_HP, KIND_RADIUS } from './pools';
import { avalancheNeed, type Block, type Game } from './state';

export const bruteScale = (hp: number): number => Math.max(1.6, Math.min(5, 0.72 * Math.cbrt(Math.max(0, hp))));
export const enemyRadius = (g: Game, i: number): number => {
  const k = g.enemies.kind[i]!;
  return k === K_BRUTE ? 0.5 * bruteScale(g.enemies.hp[i]!) : KIND_RADIUS[k]!;
};

export function gainCharge(g: Game, removed: number): void {
  g.charge = Math.min(avalancheNeed(g), g.charge + removed);
}

/** `whole`: carried off rather than broken, so a mold lets nothing loose. */
export function hitEnemy(g: Game, i: number, damage: number, cause: Cause, whole = false): void {
  const e = g.enemies;
  if (!e.alive[i]) return;
  const kind = e.kind[i]!;
  let d = damage;
  if (kind === K_CRUST) {
    if (cause === Cause.Shot) d = Math.max(0.5, d * 0.5);
    else if (cause === Cause.Blast || cause === Cause.Avalanche) d *= 2;
  }
  // Hot water softens it.
  if (g.baths.length && inAnyBath(g, e.x[i]!, e.s[i]!)) d *= 2;
  const removed = Math.min(d, e.hp[i]!);
  e.hp[i]! -= d;
  e.flash[i] = 1;
  // Points and Avalanche are paid for what was felled, not for how hard it was: a tough one is worth
  // the same as ever.
  const worth = removed * (kind === K_BRUTE ? 1 / g.mods.bigLife : KIND_HP[kind]! / e.max[i]!);
  g.score += worth * 10 * g.combo;
  gainCharge(g, worth);
  if (e.hp[i]! > 1e-6) return;
  const x = e.x[i]!, s = e.s[i]!, max = e.max[i]!;
  e.remove(i);
  g.kills++;
  g.combo = Math.min(5, g.combo + 0.1);
  g.comboTime = 1.5;
  g.events.push(Ev.Kill, x, s, max, cause, kind);
  if (kind === K_MOLD && !whole) {
    for (let k = 0; k < 3; k++) {
      const a = k * 2.1;
      const j = spawnGrime(g, K_GUNK, Math.max(-EDGE, Math.min(EDGE, x + Math.cos(a) * 0.55)), s + Math.sin(a) * 0.55 + 0.3, g.rng.next() * 6.28, -1);
      if (j >= 0) e.awake[j] = 1;
    }
  }
  if (kind === K_BRUTE) {
    const k = g.brutes.indexOf(i);
    if (k >= 0) g.brutes.splice(k, 1);
  }
}

export function detonate(g: Game, block: Block): void {
  block.alive = false;
  g.chain++;
  g.chainTime = 0.7;
  explode(g, block.x, block.s, BOMB_RADIUS * g.mods.bombRadius, BOMB_DAMAGE, 0.25 * g.mods.bombHurtScale);
}

export function hitBlock(g: Game, block: Block, damage: number): void {
  if (!block.alive || block.fuse > 0) return;
  block.hp -= damage;
  g.events.push(Ev.Hit, block.x, block.s, damage, Cause.Shot, -g.blocks.indexOf(block) - 1);
  if (block.hp > 0) return;
  block.hp = 0;
  if (block.type === 'bomb') detonate(g, block);
  else {
    block.alive = false;
    g.events.push(Ev.Break, block.x, block.s, block.type === 'box' ? 1 : 0, 0, g.blocks.indexOf(block));
  }
}

/** `duckShare`: fraction of the ducks in range that get blown away (0 for friendly blasts). */
export function explode(g: Game, x: number, s: number, radius: number, damage: number, duckShare: number): void {
  const e = g.enemies;
  g.events.push(Ev.Blast, x, s, radius, duckShare > 0 ? 1 : 0, g.ticks);
  // Snapshot first: what a mold releases when it dies is born after the blast.
  let count = 0;
  for (let i = 0; i < e.high; i++) if (e.alive[i]) g.targets[count++] = i;
  for (let k = 0; k < count; k++) {
    const i = g.targets[k]!;
    const dx = e.x[i]! - x, ds = e.s[i]! - s, d = Math.hypot(dx, ds), reach = radius + enemyRadius(g, i) * 0.6;
    if (d > reach) continue;
    if (e.kind[i] !== K_BRUTE) {
      const push = (1 - d / reach) * 7;
      e.kx[i]! += (dx / (d + 0.2)) * push;
      e.ks[i]! += (ds / (d + 0.2)) * push;
    }
    hitEnemy(g, i, damage, Cause.Blast);
  }
  for (const b of g.blocks) {
    if (!b.alive || Math.hypot(b.x - x, b.s - s) > radius + 0.8) continue;
    if (b.type === 'bomb') { if (!(b.fuse > 0)) b.fuse = 0.14; }
    else hitBlock(g, b, damage);
  }
  if (g.boss && Math.hypot(g.boss.x - x, g.boss.s - s) < radius + BOSS_RADIUS[g.boss.id] * 0.6) hitBoss(g, damage, Cause.Blast, x);
  if (duckShare <= 0) return;
  const bodies = g.bodies;
  for (let i = bodies.count - 1; i >= 0; i--) {
    if (i >= bodies.count || Math.hypot(bodies.x[i]! - x, bodies.s[i]! - s) > radius) continue;
    if (bodies.tier[i]) damageBody(g, i, Math.ceil(bodies.hp[i]! * duckShare), Cause.Blast);
    else if (g.rng.next() < duckShare) damageBody(g, i, 1, Cause.Blast);
  }
}

export const KAMIKAZE_RADIUS = 1, KAMIKAZE_DAMAGE = 2;

export function popKamikazes(g: Game): void {
  for (let i = 0; i < g.pops.length; i += 2) explode(g, g.pops[i]!, g.pops[i + 1]!, KAMIKAZE_RADIUS, KAMIKAZE_DAMAGE, 0);
  g.pops.length = 0;
}

export function moveBullets(g: Game): void {
  const u = g.bullets, e = g.enemies, step = BULLET_SPEED * DT;
  for (let i = 0; i < u.alive.length; i++) {
    if (!u.alive[i]) continue;
    const x = u.x[i]!, from = u.s[i]!, to = from + step;
    u.ps[i] = from; u.s[i] = to;
    if ((u.left[i]! -= step) <= 0) { u.alive[i] = 0; continue; }
    if (u.hits[i]) { rollBall(g, i, x, from, to); continue; }
    if (hitScenery(g, x, from, to, u.damage[i]!)) { u.alive[i] = 0; continue; }
    const n = g.grid.query(x, to - 0.2, 0.75, 0.75, g.scratch);
    for (let k = 0; k < n; k++) {
      const j = g.scratch[k]!;
      if (!e.alive[j] || e.kind[j] === K_BRUTE || u.last[i] === j) continue;
      const r = KIND_RADIUS[e.kind[j]!]! + 0.14, dx = e.x[j]! - x, ds = e.s[j]! - to;
      if (dx * dx + ds * ds > r * r) continue;
      hitEnemy(g, j, u.damage[i]!, Cause.Shot);
      u.last[i] = j;
      if (u.pierce[i]! > 0) u.pierce[i]!--;
      else u.alive[i] = 0;
      break;
    }
    if (!u.alive[i]) continue;
    if (u.alive[i] && g.boss && bossInWay(g.boss, x, to)) {
      hitBoss(g, u.damage[i]!, Cause.Shot, x);
      u.alive[i] = 0;
      continue;
    }
    for (const j of g.brutes) {
      const r = enemyRadius(g, j), dx = e.x[j]! - x, ds = e.s[j]! - to;
      if (dx * dx + ds * ds > r * r) continue;
      g.events.push(Ev.Hit, x, to, u.damage[i]!, Cause.Shot, 0);
      hitEnemy(g, j, u.damage[i]!, Cause.Shot);
      u.alive[i] = 0;
      break;
    }
  }
}

/**
 * A ball of water is several droplets in one: each enemy takes as many of its hits as it needs to die and
 * the rest carry on, so it does what its droplets would have done. Big things take all that is left.
 */
function rollBall(g: Game, i: number, x: number, from: number, to: number): void {
  const u = g.bullets, e = g.enemies, unit = u.damage[i]!;
  // Pierce only ever meant more small enemies per droplet.
  const whole = () => (u.hits[i]! / (u.pierce[i]! + 1)) * unit;
  const spend = () => { u.alive[i] = 0; };
  if (hitScenery(g, x, from, to, whole())) return spend();
  const n = g.grid.query(x, to - 0.2, 0.75, 0.75, g.scratch);
  for (let k = 0; k < n && u.hits[i]; k++) {
    const j = g.scratch[k]!;
    if (!e.alive[j] || e.kind[j] === K_BRUTE) continue;
    const r = KIND_RADIUS[e.kind[j]!]! + 0.2, dx = e.x[j]! - x, ds = e.s[j]! - to;
    if (dx * dx + ds * ds > r * r) continue;
    const per = e.kind[j] === K_CRUST ? Math.max(0.5, unit * 0.5) : unit;
    const hits = Math.min(u.hits[i]!, Math.ceil(e.hp[j]! / per));
    u.hits[i]! -= hits;
    hitEnemy(g, j, hits * unit, Cause.Shot);
  }
  if (!u.hits[i]) return spend();
  if (g.boss && bossInWay(g.boss, x, to)) {
    hitBoss(g, whole(), Cause.Shot, x);
    return spend();
  }
  for (const j of g.brutes) {
    const r = enemyRadius(g, j), dx = e.x[j]! - x, ds = e.s[j]! - to;
    if (dx * dx + ds * ds > r * r) continue;
    const damage = whole();
    g.events.push(Ev.Hit, x, to, damage, Cause.Shot, 0);
    hitEnemy(g, j, damage, Cause.Shot);
    return spend();
  }
}

/** Doors, charge gates and solid things stop droplets. */
function hitScenery(g: Game, x: number, from: number, to: number, damage: number): boolean {
  for (const h of g.hordes) {
    const door = h.item.door;
    if (!door || h.open) continue;
    const s = h.item.s - 0.8;
    if (from <= s && to > s && Math.abs(x - h.item.x) < h.item.w / 2 + 0.2) return true;
  }
  for (const gate of g.gates) {
    const c = gate.item.charge;
    // A gate on the move may have crept past a droplet between steps.
    if (!c || gate.used || from > gate.s + gate.drift * DT || to <= gate.s || Math.abs(x - gate.x) > gate.item.w / 2) continue;
    chargeGate(g, gate, damage / c.per);
    return true;
  }
  for (const b of g.blocks) {
    if (!b.alive || Math.abs(b.s - to) > 0.75 || Math.abs(b.x - x) > (b.type === 'soap' ? 1.15 : 0.85)) continue;
    hitBlock(g, b, damage);
    return true;
  }
  return false;
}

export function chargeGate(g: Game, gate: Game['gates'][number], amount: number): void {
  const c = gate.item.charge;
  if (!c || gate.used || gate.value >= c.max) return;
  gate.hits += amount;
  const whole = Math.floor(gate.hits + 1e-9);
  if (!whole) return;
  gate.hits -= whole;
  const before = gate.value;
  gate.value = Math.min(c.max, gate.value + whole);
  if (before < 0 && gate.value >= 0) g.events.push(Ev.ChargeFlip, gate.x, gate.s, gate.value, 0, g.gates.indexOf(gate));
}

export function startAvalanche(g: Game): void {
  if (g.wave > 0 || g.charge < avalancheNeed(g)) return;
  g.charge = 0;
  g.uses++;
  g.wave = 0.001;
  g.waveFrom = g.flock.s;
  g.swept.fill(0);
  g.flock.invuln = 1.5;
  g.events.push(Ev.Avalanche, g.flock.x, g.flock.s);
}

export function moveWave(g: Game): void {
  if (!(g.wave > 0)) return;
  const before = g.waveFrom + g.wave;
  g.wave += AVALANCHE_SPEED * DT;
  const front = g.waveFrom + g.wave, e = g.enemies, damage = AVALANCHE_DAMAGE * g.mods.avalanchePower;
  for (let i = 0; i < e.high; i++) {
    if (!e.alive[i] || g.swept[i] || e.s[i]! > front || e.s[i]! < g.waveFrom - 2 || e.door[i]! >= 0) continue;
    g.swept[i] = 1;
    if (e.kind[i] !== K_BRUTE) e.ks[i]! += 9;
    else e.ks[i]! += 3;
    hitEnemy(g, i, damage, Cause.Avalanche);
  }
  for (const b of g.blocks) if (b.alive && b.s > before && b.s <= front) hitBlock(g, b, damage);
  for (const gate of g.gates) if (gate.s > before && gate.s <= front) chargeGate(g, gate, 10 * g.mods.avalanchePower);
  if (g.boss && g.boss.s <= front && g.boss.waveSeen !== g.uses) {
    g.boss.waveSeen = g.uses;
    hitBoss(g, AVALANCHE_DAMAGE * 8 * g.mods.avalanchePower, Cause.Avalanche, g.boss.x);
  }
  if (g.wave >= AVALANCHE_REACH) g.wave = 0;
}

/** Life for life, one to one. Brutes bite over time instead and stop the flock. */
export function contact(g: Game): void {
  const e = g.enemies, b = g.bodies, f = g.flock;
  for (let i = b.count - 1; i >= 0; i--) {
    if (i >= b.count) continue;
    const r = BODY_RADIUS[b.tier[i]!]!, x = b.x[i]!, s = b.s[i]!;
    const n = g.grid.query(x, s, r + 0.55, r + 0.55, g.scratch);
    for (let k = 0; k < n; k++) {
      const j = g.scratch[k]!;
      if (!e.alive[j] || e.kind[j] === K_BRUTE || e.door[j]! >= 0) continue;
      const reach = r + KIND_RADIUS[e.kind[j]!]! * 0.8, dx = e.x[j]! - x, ds = e.s[j]! - s;
      if (dx * dx + ds * ds > reach * reach) continue;
      if (e.kind[j] === K_GUNK) {
        // Gunk pops against any duck, but only every third one knocks it over. A tough one counts for as
        // many as the life it has, and keeps what this duck cannot take for the next.
        if (f.invuln > 0) {
          hitEnemy(g, j, e.hp[j]!, Cause.Contact);
          continue;
        }
        const taken = Math.min(e.hp[j]!, GUNK_PER_DUCK * b.hp[i]! - b.grime[i]!);
        hitEnemy(g, j, taken, Cause.Contact);
        b.grime[i]! += Math.ceil(taken);
        const knocks = Math.floor(b.grime[i]! / GUNK_PER_DUCK);
        if (!knocks) continue;
        b.grime[i]! -= knocks * GUNK_PER_DUCK;
        damageBody(g, i, knocks, Cause.Contact);
      } else {
        const bite = Math.min(Math.ceil(e.hp[j]!), b.hp[i]!);
        const dealt = f.invuln > 0 ? e.hp[j]! : damageBody(g, i, bite, Cause.Contact);
        hitEnemy(g, j, dealt, Cause.Contact);
      }
      if (i >= b.count || b.x[i] !== x || b.s[i] !== s) break;
    }
  }
  f.blocked = false;
  // Backwards: a brute that dies leaves the list.
  for (let n = g.brutes.length - 1; n >= 0; n--) {
    const j = g.brutes[n]!;
    const radius = enemyRadius(g, j);
    let touching = -1;
    for (let i = 0; i < b.count && touching < 0; i++) {
      if (Math.hypot(e.x[j]! - b.x[i]!, e.s[j]! - b.s[i]!) < radius + BODY_RADIUS[b.tier[i]!]!) touching = i;
    }
    if (touching < 0) continue;
    if (e.s[j]! > f.s) f.blocked = true;
    f.biteAcc += 40 * DT;
    const bite = Math.floor(Math.min(f.biteAcc, e.hp[j]!));
    if (bite < 1) continue;
    f.biteAcc -= bite;
    const x = b.x[touching]!, s = b.s[touching]!;
    const dealt = f.invuln > 0 ? bite : damageBody(g, touching, bite, Cause.Contact);
    g.events.push(Ev.Bite, x, s, dealt);
    hitEnemy(g, j, dealt, Cause.Contact);
  }
}
