/**
 * The boss fight: it stands at the end of the channel and goes through a cycle of moves, each attack
 * announced on the water before it lands, with gates and gunk sent in between to rebuild the flock.
 * At half health it changes its ways, and it goes out with the biggest bang of the world.
 */
import { DT } from '../constants';
import { explode, hitEnemy } from '../combat';
import { Cause, Ev } from '../events';
import { damageBody } from '../flock';
import { K_GUNK, KIND_HP } from '../pools';
import { materialise, type Game, type Hazard } from '../state';
import type { BossId, Op } from '../types';
import { hordeLayout } from '../world';
import { DURATIONS, type Boss, type Mood, type Move } from './state';

/** Moves of each phase, round and round. */
const CYCLES: Record<BossId, [Move[], Move[]]> = {
  plug: [['gifts', 'chain', 'gifts', 'drain'], ['gifts', 'chain', 'drains', 'chain']],
  grease: [['gifts', 'chain'], ['gifts', 'chain']],
  hairkraken: [['gifts', 'chain'], ['gifts', 'chain']],
  clog: [['gifts', 'chain'], ['gifts', 'chain']],
};
/** How close the flock must come for the boss to rise. */
const RISE_AT = 24;
const DRAIN_SECONDS = 3.6, DRAIN_RADIUS = 2.3;
/** Share of the ducks a sweep knocks out of the half it crosses. */
const SWEEP = 0.5;
/** A sweep leaves a strip down the middle alone, so a big flock can get out of its way. The view draws the same edge. */
export const SWEEP_FROM = 0.6;
const GIFT_SPEED = 4;

/** Boss whirlpools go away by themselves. */
const fading = new WeakMap<Hazard, number>();

function enter(b: Boss, mood: Mood): void {
  b.mood = mood;
  b.time = 0;
}

export function updateBoss(g: Game): void {
  const b = g.boss;
  if (!b || b.mood === 'beaten') return;
  b.time += DT;
  if (b.flash > 0) b.flash = Math.max(0, b.flash - DT * 6);
  fadeDrains(g);
  if (b.mood === 'waiting') {
    if (g.flock.s >= b.stop - RISE_AT) {
      enter(b, 'entering');
      g.events.push(Ev.BossEnter, b.x, b.s);
    }
    return;
  }
  if (b.mood !== 'dying') {
    if (b.hp <= 0) return die(g, b);
    if (b.phase === 1 && b.hp <= b.max / 2) {
      b.phase = 2;
      b.step = 0;
      clearDrains(g);
      enter(b, 'rage');
      g.events.push(Ev.BossRage, b.x, b.s);
      return;
    }
  }
  switch (b.mood) {
    case 'entering':
      // The fight starts once the flock has arrived too.
      if (b.time >= DURATIONS.entering && g.flock.s >= b.stop - 0.1) enter(b, 'idle');
      break;
    case 'idle':
      if (b.time >= DURATIONS.idle) nextMove(g, b);
      break;
    case 'tell':
      if (b.time >= DURATIONS.tell) strike(g, b);
      break;
    case 'strike':
      if (b.time >= DURATIONS.strike) {
        enter(b, 'open');
        g.events.push(Ev.BossOpen, b.x, b.s);
      }
      break;
    case 'open':
      if (b.time >= DURATIONS.open) enter(b, 'idle');
      break;
    case 'rest':
      if (b.time >= DURATIONS.rest) enter(b, 'idle');
      break;
    case 'rage':
      if (b.time >= DURATIONS.rage) enter(b, 'idle');
      break;
    case 'dying':
      perish(g, b);
      break;
  }
}

function nextMove(g: Game, b: Boss): void {
  const cycle = CYCLES[b.id][b.phase - 1]!;
  b.move = cycle[b.step++ % cycle.length]!;
  const f = g.flock;
  if (b.move === 'gifts') {
    sendGifts(g, b);
    enter(b, 'rest');
    return;
  }
  if (b.move === 'chain') {
    b.side = Math.abs(f.x) > 0.4 ? Math.sign(f.x) : g.rng.next() < 0.5 ? -1 : 1;
    b.marks = [b.side * 2.35];
  } else {
    const aim = Math.max(-2.4, Math.min(2.4, f.x));
    b.marks = b.move === 'drains' ? [aim, aim > 0 ? aim - 3.9 : aim + 3.9] : [aim];
  }
  enter(b, 'tell');
  g.events.push(Ev.BossTell, b.marks[0]!, f.s, DURATIONS.tell, b.move === 'chain' ? 0 : 1);
}

function strike(g: Game, b: Boss): void {
  const f = g.flock;
  g.events.push(Ev.BossStrike, b.marks[0]!, f.s, b.side, b.move === 'chain' ? 0 : 1);
  if (b.move === 'chain') {
    enter(b, 'strike');
    sweep(g, b.side);
    return;
  }
  for (const x of b.marks) {
    const item = { t: 'drain' as const, s: f.s, x, r: DRAIN_RADIUS };
    materialise(g, item);
    fading.set(g.hazards[g.hazards.length - 1]!, DRAIN_SECONDS);
  }
  enter(b, 'rest');
}

/** The chain comes down on one half of the channel. */
function sweep(g: Game, side: number): void {
  const b = g.bodies;
  for (let i = b.count - 1; i >= 0; i--) {
    if (i >= b.count || b.x[i]! * side < SWEEP_FROM) continue;
    if (b.tier[i]) damageBody(g, i, Math.ceil(b.hp[i]! * SWEEP), Cause.Boss);
    else if (g.rng.next() < SWEEP) damageBody(g, i, 1, Cause.Boss);
  }
}

function sendGifts(g: Game, b: Boss): void {
  const flip = g.rng.next() < 0.5 ? -1 : 1, pair = 10_000 + b.sent++;
  const s = b.s - 3.5;
  // A sure thing on one side; on the other more, for whoever spends droplets on it instead of on the boss.
  const offers: { x: number; op: Op; charge?: { per: number; max: number } }[] = [
    { x: -2.35 * flip, op: { k: 'add', v: b.phase === 1 ? 22 : 28 } },
    { x: 2.35 * flip, op: { k: 'add', v: -10 }, charge: { per: 5, max: 45 } },
  ];
  for (const offer of offers) {
    materialise(g, { t: 'gate', s, x: offer.x, w: 4.5, op: offer.op, charge: offer.charge, pair });
    g.gates[g.gates.length - 1]!.drift = GIFT_SPEED;
  }
  const n = b.phase === 1 ? 100 : 150;
  hordeLayout({ t: 'horde', s: b.s - 2, x: 0, w: 7.5, n, kind: 'gunk' }, 1, g.rng, (_kind, x, at, phase) => {
    const i = g.enemies.spawn(K_GUNK, x, at, KIND_HP[K_GUNK], phase, -1);
    if (i >= 0) g.enemies.awake[i] = 1;
  });
}

function fadeDrains(g: Game): void {
  for (let i = g.hazards.length - 1; i >= 0; i--) {
    const h = g.hazards[i]!, left = fading.get(h);
    if (left === undefined) continue;
    if (left <= DT) g.hazards.splice(i, 1);
    else fading.set(h, left - DT);
  }
}

function clearDrains(g: Game): void {
  for (let i = g.hazards.length - 1; i >= 0; i--) if (fading.has(g.hazards[i]!)) g.hazards.splice(i, 1);
}

function die(g: Game, b: Boss): void {
  enter(b, 'dying');
  clearDrains(g);
  for (const gate of g.gates) if (gate.drift) gate.used = true;
  g.flock.invuln = DURATIONS.dying + 1;
  g.events.push(Ev.BossDie, b.x, b.s);
}

/** Five blasts one after another, then everything that was with it goes too and it rains pearls. */
function perish(g: Game, b: Boss): void {
  const due = Math.min(5, Math.floor((b.time - 0.1) / 0.3) + 1);
  while (b.bursts < due) {
    const k = b.bursts++;
    explode(g, b.x + [-1.8, 1.6, -0.6, 2, 0][k]!, b.s + [0.5, -0.8, 1.2, 0.2, 0][k]!, 3.5, 40, 0);
  }
  if (b.time < DURATIONS.dying) return;
  const e = g.enemies;
  for (let i = 0; i < e.high; i++) if (e.alive[i]) hitEnemy(g, i, e.hp[i]!, Cause.Blast);
  for (let i = 0; i < 40; i++) {
    // Scattered over the whole run-out, from a hash of the number so it is the same every time.
    g.pearls.push({ x: Math.sin(i * 2.4) * 3.6, s: g.flock.s + 2.5 + (i / 40) * 13 + Math.sin(i * 7.7), taken: false });
  }
  enter(b, 'beaten');
  g.events.push(Ev.BossGone, b.x, b.s);
}
