/**
 * El Gran Atasco: wedged in the mouth of a great pipe, wearing everything that ever went down a drain. It
 * throws its things, and each one shot back hits it in the mouth; while it still wears some, they armour it.
 * From just over half health it charges down the channel, and at the end only holds on while the flock's
 * Avalanche fills up to flush it out.
 */
import { gainCharge, startAvalanche } from '../combat';
import { BODY_RADIUS, DT, EDGE } from '../constants';
import { Cause, Ev } from '../events';
import { damageBody } from '../flock';
import { spawnGrime } from '../grime';
import { K_GUNK } from '../pools';
import { avalancheNeed, type Game } from '../state';
import { enter, sendGifts } from './moves';
import { DURATIONS, type Boss, type Junk, type JunkKind } from './state';

/** Shares of its health at which it gets angry, and at which it can do no more than hold on. */
export const CLOG_RAGE = 0.55, CLOG_CLING = 0.2;
/** In splash it gives up sooner, and the wave goes by itself this long after filling. */
const SPLASH_CLING = 0.4, SPLASH_RELEASE = 2;
export const clingAt = (g: Game): number => (g.difficulty === 'splash' ? SPLASH_CLING : CLOG_CLING);
/** Things it wears, and what each one shot back takes off it, as a share of its health. */
export const WORN = 5, JUNK_COST = 0.08;
/** Half the width of what each thing covers. A sock lies across half the channel. */
export const JUNK_HALF: Record<JunkKind, number> = { can: 1.3, sock: 2.15, brush: 1.1 };
/** Seconds a thing floats; splash has all the time it needs. */
export const JUNK_SECONDS = 5, JUNK_SPLASH = 8;
/** What a thing takes to be sent back, as a share of the boss's health. */
const JUNK_HP = 0.012;
/** How far beyond the foremost duck each thing comes down; the can drops by the boss and rolls from there. */
const JUNK_GAP: Record<JunkKind, number> = { can: Infinity, sock: 2, brush: 0.8 };
/** Nothing comes down closer to the boss than this. */
const JUNK_CLEAR = 3.3;
export const junkSpot = (g: Game, b: Boss, kind: JunkKind): number => Math.min(b.s - JUNK_CLEAR, g.flock.s + g.flock.halfD + JUNK_GAP[kind]);
const KINDS: readonly JunkKind[] = ['can', 'sock', 'brush'];
/** Where the can stops rolling, ahead of the flock. */
const CAN_REACH = 0.5;
const CAN_BITE = 1, BRUSH_BITE = 0.6, BRUSH_EVERY = 1, BRUSH_REACH = 1.4;
/** The stream of gunk: how long, how wide, and how many Pringues a second. */
export const FLOOD_SECONDS = 3, FLOOD_HALF = 1.1, FLOOD_RATE = 90, FLOOD_LANES = [-1.6, 0, 1.6] as const;
/** The charge: seconds of warning, half the width of the way it leaves clear, and share of the rest it knocks out. */
export const CHARGE_TELL = 1.2, CHARGE_HALF = 1.4, CHARGE_BITE = 1;
export const CHARGE_GAPS = [-(EDGE - CHARGE_HALF), 0, EDGE - CHARGE_HALF] as const;
/** Seconds it sees stars after a charge. */
export const DAZE_SECONDS = 2;
/** Seconds the Avalanche takes to fill while it holds on. */
export const FILL_SECONDS = 3;
const THROW_HASTE = 1.4;
/** It is mean with its gates, though not to a small flock. */
const SMALL_FLOCK = 150, GIFT_HELP = 40, GIFT_STINT = -20;

/** Whether its mouth is open: spitting, or dazed. */
export const gaping = (b: Boss): boolean => b.mood === 'open';
/** The lane it is spitting down, or nothing. */
export const flooding = (b: Boss): number | undefined => (b.move === 'flood' && b.mood === 'open' ? b.marks[0] : undefined);
/** Whether the things it wears still soften the blows. */
export const armoured = (g: Game, b: Boss): boolean => b.worn > 0 && b.phase === 1 && g.difficulty !== 'splash';
/** The least its health can be brought to before it holds on: the end is always the Avalanche's to give. */
export const clogFloor = (g: Game, b: Boss): number => (b.clung ? 0 : b.max * (b.phase === 1 ? CLOG_RAGE - 0.05 : clingAt(g)));
export const junkSeconds = (g: Game): number => (g.difficulty === 'splash' ? JUNK_SPLASH : JUNK_SECONDS);

/** The thing floating in the way of something coming up the channel at `x`: the nearest one. */
export function junkAt(b: Boss, x: number): Junk | undefined {
  let found: Junk | undefined;
  for (const j of b.junk) if (Math.abs(x - j.x) < JUNK_HALF[j.kind] && (!found || j.s < found.s)) found = j;
  return found;
}

/** What it throws stays where it falls until shot back or sunk, whatever its mood. */
export function clogTick(g: Game, b: Boss): void {
  const life = junkSeconds(g);
  for (let i = b.junk.length - 1; i >= 0; i--) {
    const j = b.junk[i]!;
    j.age += DT;
    if (j.kind === 'can') roll(g, j, life);
    else if (j.kind === 'brush') scrub(g, j);
    if (j.age < life) continue;
    b.junk.splice(i, 1);
    // What it can, it takes back.
    if (b.phase === 1) b.worn++;
    g.events.push(Ev.JunkBack, j.x, j.s);
  }
  if (b.mood === 'open' && b.move === 'flood') spit(g, b);
  if (b.mood === 'cling') fill(g, b);
  else if (!b.clung && b.phase === 2 && b.hp <= b.max * clingAt(g) && b.mood !== 'rage' && b.mood !== 'dying') cling(g, b);
}

/** From here it sheds what it still wears and throws no more. */
export function clogRage(b: Boss): void {
  b.worn = 0;
}

function cling(g: Game, b: Boss): void {
  b.clung = true;
  b.junk.length = 0;
  b.told = false;
  enter(b, 'cling');
  g.events.push(Ev.BossBubble, b.x, g.flock.s, FILL_SECONDS, 1);
}

/** The pipe creaks and the water pushes from behind: the meter fills by itself, and says when it has. */
function fill(g: Game, b: Boss): void {
  gainCharge(g, (avalancheNeed(g) / FILL_SECONDS) * DT);
  const full = g.charge >= avalancheNeed(g) - 1e-6;
  if (full && !b.told) g.events.push(Ev.Patalancha, g.flock.x, g.flock.s);
  b.told = full;
  if (g.difficulty === 'splash' && b.time >= FILL_SECONDS + SPLASH_RELEASE) startAvalanche(g);
}

export function clogMove(g: Game, b: Boss): void {
  const f = g.flock;
  if (b.move === 'gifts') {
    sendGifts(g, b, (g.difficulty === 'splash' ? 0 : GIFT_STINT) + (f.n < SMALL_FLOCK && g.difficulty !== 'storm' ? GIFT_HELP : 0));
    enter(b, 'rest');
    return;
  }
  // With nothing left to throw, it spits instead.
  if (b.move === 'junk' && !b.worn) b.move = 'flood';
  if (b.move === 'junk') {
    const kind = KINDS[b.thrown % KINDS.length]!, half = JUNK_HALF[kind];
    // The sock covers the whole half the flock is on; the rest come down on the flock.
    b.marks = [kind === 'sock' ? (f.x > 0 || (f.x === 0 && g.rng.next() < 0.5) ? 1 : -1) * (EDGE - half) : Math.max(half - EDGE, Math.min(EDGE - half, f.x))];
    g.events.push(Ev.BossTell, b.marks[0]!, junkSpot(g, b, kind), DURATIONS.tell, 7);
  } else if (b.move === 'flood') {
    b.marks = [FLOOD_LANES[g.rng.int(3)]!];
    g.events.push(Ev.BossTell, b.marks[0]!, f.s, DURATIONS.tell, 8);
  } else {
    // The mark is the middle of the one way that stays clear.
    b.marks = [CHARGE_GAPS[g.rng.int(3)]!];
    g.events.push(Ev.BossTell, b.marks[0]!, f.s, CHARGE_TELL, 9);
  }
  enter(b, 'tell');
}

/** The moods of its attacks: telling, striking and standing open. */
export function clogAct(g: Game, b: Boss): void {
  if (b.mood === 'tell') {
    if (b.time >= (b.move === 'charge' ? CHARGE_TELL : DURATIONS.tell)) strike(g, b);
  } else if (b.mood === 'strike') {
    if (b.time < DURATIONS.strike) return;
    enter(b, 'open');
    // Only a charge has a strike, and it leaves him dizzy.
    g.events.push(Ev.BossOpen, b.x, b.s, 1);
  } else if (b.time >= (b.move === 'flood' ? FLOOD_SECONDS : DAZE_SECONDS)) enter(b, 'idle');
}

function strike(g: Game, b: Boss): void {
  const f = g.flock, x = b.marks[0]!;
  if (b.move === 'junk') {
    const kind = KINDS[b.thrown++ % KINDS.length]!, hp = Math.max(1, Math.round(b.max * JUNK_HP));
    b.worn--;
    const s = junkSpot(g, b, kind);
    b.junk.push({ kind, x, s, hp, max: hp, age: 0, wait: 0 });
    g.events.push(Ev.BossStrike, x, s, 0, 7);
    enter(b, 'rest');
    // A short breather: the next thing is soon on its way.
    b.time = THROW_HASTE;
    return;
  }
  if (b.move === 'flood') {
    g.events.push(Ev.BossStrike, x, f.s, 0, 8);
    b.owed = 0;
    enter(b, 'open');
    g.events.push(Ev.BossOpen, b.x, b.s);
    return;
  }
  g.events.push(Ev.BossStrike, x, f.s, 0, 9);
  enter(b, 'strike');
  crush(g, (at) => Math.abs(at - x) > CHARGE_HALF, CHARGE_BITE);
}

/** Knocks `share` of whoever is where `hit` says. */
function crush(g: Game, hit: (x: number, s: number) => boolean, share: number): void {
  const b = g.bodies;
  for (let i = b.count - 1; i >= 0; i--) {
    if (i >= b.count || !hit(b.x[i]!, b.s[i]!)) continue;
    if (b.tier[i]) damageBody(g, i, Math.ceil(b.hp[i]! * share), Cause.Boss);
    else if (g.rng.next() < share) damageBody(g, i, 1, Cause.Boss);
  }
}

/** The can rolls up to the flock and goes through it once. */
function roll(g: Game, j: Junk, life: number): void {
  // At a pace that brings it to the foremost duck a little before it would sink.
  const stop = g.flock.s + g.flock.halfD + CAN_REACH, speed = Math.max(0, j.s - stop) / Math.max(DT, life - 0.8 - j.age);
  j.s = Math.max(stop, j.s - speed * DT);
  if (j.wait || j.s > stop) return;
  j.wait = 1;
  crush(g, (x) => Math.abs(x - j.x) < JUNK_HALF.can, CAN_BITE);
}

/** The brush spins where it fell and scrubs whoever swims up to it. */
function scrub(g: Game, j: Junk): void {
  if ((j.wait -= DT) > 0) return;
  j.wait = BRUSH_EVERY;
  crush(g, (x, s) => Math.hypot(x - j.x, s - j.s) < BRUSH_REACH + BODY_RADIUS[0]!, BRUSH_BITE);
}

/** A stream of Pringues down the marked lane. */
function spit(g: Game, b: Boss): void {
  const x = b.marks[0]!;
  b.owed += FLOOD_RATE * DT;
  for (; b.owed >= 1; b.owed--) {
    const i = spawnGrime(g, K_GUNK, x + (g.rng.next() - 0.5) * FLOOD_HALF * 1.6, b.s - 2.5 - g.rng.next(), g.rng.next() * 6.28, -1);
    if (i >= 0) g.enemies.awake[i] = 1;
  }
}

export function hurtJunk(g: Game, b: Boss, j: Junk, damage: number, cause: Cause): void {
  j.hp -= damage;
  g.events.push(Ev.BossHit, j.x, j.s, Math.min(damage, damage + j.hp), 0, cause);
  if (j.hp > 0) return;
  b.junk.splice(b.junk.indexOf(j), 1);
  const removed = Math.max(0, Math.min(b.hp - clogFloor(g, b), Math.round(b.max * JUNK_COST)));
  b.hp -= removed;
  b.flash = 1;
  g.score += removed * 4 * g.combo;
  gainCharge(g, removed * 0.15);
  g.events.push(Ev.Junk, j.x, j.s, removed, KINDS.indexOf(j.kind));
}
