/** One fixed step of the game. Pure: the same state and input always give the same result. */
import { DT, EDGE, FORMATION_COOLDOWN, LATERAL, SPEED } from './constants';
import { updateBoss } from './boss';
import { greaseSteer } from './boss/grease';
import { shake, TANGLE_SPEED } from './boss/hair';
import { contact, moveBullets, moveWave, popKamikazes, startAvalanche } from './combat';
import { shoot } from './shooting';
import { moveToys } from './weapons';
import { leaveBaths, updateBaths } from './jacuzzi';
import { Cause, Ev } from './events';
import { layout, merge, placeBodies, split } from './flock';
import { edgeAt } from './narrow';
import { holdAtShore, land, updateForks, updateLeaps } from './leap';
import { DIFFICULTY, type Game, type Leap } from './state';
import type { Input } from './types';
import { collectPearls, crossGates, moveEnemies, moveGates, openBox, openDoors, spawn, specialists, updateBlocks, updateHazards, updateLobs } from './world';

export function lateralLimit(g: Game): number {
  const edge = edgeAt(g.narrows, g.flock.s);
  return Math.max(1.6 - (EDGE - edge), Math.min(4, edge - g.flock.halfW * 0.8));
}

export function step(g: Game, input: Input): void {
  g.events.clear();
  if (g.phase !== 'play') return;
  g.ticks++;
  g.time = g.ticks * DT;
  const f = g.flock, b = g.bodies;
  f.px = f.x; f.ps = f.s;
  for (let i = 0; i < b.count; i++) { b.px[i] = b.x[i]!; b.ps[i] = b.s[i]!; }

  if (f.formationCd > 0) f.formationCd -= DT;
  if (input.formation >= 0 && input.formation !== f.formation && f.formationCd <= 0) {
    f.formation = input.formation as Game['flock']['formation'];
    f.formationCd = FORMATION_COOLDOWN;
    if (g.boss && g.boss.tangled > 0) shake(g, g.boss);
  }
  const limit = lateralLimit(g);
  const speed = LATERAL * (f.formation === 2 ? 1.3 : 1) * (g.boss && g.boss.tangled > 0 ? TANGLE_SPEED : 1) * g.mods.lateral * DT;
  const want = Math.max(-limit, Math.min(limit, input.x + f.sweep));
  if (g.boss?.id === 'grease') greaseSteer(g, g.boss, want, speed);
  else f.x += Math.max(-speed, Math.min(speed, want - f.x));
  if (g.load > 0) {
    g.load = Math.max(0, g.load - DT);
    if (!g.load) g.events.push(Ev.Fling, f.x, f.s);
  } else if (!f.blocked) f.s += SPEED * DT;
  if (g.boss && g.boss.mood !== 'beaten') f.s = Math.min(f.s, g.boss.stop);
  if (f.invuln > 0) f.invuln -= DT;

  const lights = g.level.blackout;
  if (lights) for (const [back, at] of lights.entries()) if (f.ps < at && f.s >= at) g.events.push(Ev.Blackout, f.x, f.s, back);
  updateForks(g);
  updateLeaps(g);
  spawn(g);
  openDoors(g);
  layout(g);
  placeBodies(g);
  // In the air nothing can touch the flock: it only steers and picks up pearls.
  if (g.air) fly(g, g.air);
  else swim(g, input);
  split(g);
  merge(g);
  f.vx = (f.x - f.px) / DT;
  timers(g);

  if (f.n <= 0) {
    g.phase = 'lost';
    g.events.push(Ev.Lose, f.x, f.s, 0, Cause.Contact);
  } else if (f.s >= g.level.length) {
    g.phase = 'won';
    g.score += f.n * 25;
    g.stars = 1 + (f.n >= g.level.stars[0] ? 1 : 0) + (f.n >= g.level.stars[1] ? 1 : 0);
    g.events.push(Ev.Win, f.x, f.s, f.n, g.stars);
  }
}

function fly(g: Game, leap: Leap): void {
  leaveBaths(g);
  moveGates(g);
  moveEnemies(g);
  holdAtShore(g);
  updateLobs(g);
  collectPearls(g);
  if (g.flock.s >= leap.to) land(g);
}

function swim(g: Game, input: Input): void {
  const f = g.flock, e = g.enemies;
  updateBlocks(g);
  moveGates(g);
  moveEnemies(g);
  g.grid.clear();
  for (let i = 0; i < e.high; i++) if (e.alive[i] && e.kind[i] !== 4 && e.s[i]! - f.s < 50) g.grid.insert(i, e.x[i]!, e.s[i]!);
  updateBoss(g);
  if (input.avalanche) startAvalanche(g);
  moveWave(g);
  updateBaths(g);
  shoot(g);
  moveBullets(g);
  moveToys(g);
  contact(g);
  updateHazards(g);
  updateLobs(g);
  specialists(g);
  popKamikazes(g);
  // Boxes broken this step hand out their prize.
  for (let k = 0, n = g.events.length; k < n; k++) {
    const ev = g.events.list[k]!;
    if (ev.type === Ev.Break && ev.a === 1) openBox(g, ev.id);
  }
  crossGates(g);
  collectPearls(g);
}

function timers(g: Game): void {
  if (g.comboTime > 0 && (g.comboTime -= DT) <= 0) g.combo = 1;
  if (g.chainTime > 0 && (g.chainTime -= DT) <= 0) {
    if (g.chain > 1) {
      const bonus = Math.min(2000, 5 * g.chain * g.chain);
      g.score += bonus;
      g.events.push(Ev.Combo, g.flock.x, g.flock.s, g.chain, bonus);
    }
    g.chain = 0;
  }
}

export const finalScore = (g: Game): number => Math.round(g.score * DIFFICULTY[g.difficulty].score);
/** Pearls picked up, plus ten for each star not earned before, plus one per thousand points. */
export const earnedPearls = (g: Game, starsBefore = 0): number =>
  Math.round(g.pearlCount * g.mods.pearls) + 10 * Math.max(0, g.stars - starsBefore) + Math.floor(finalScore(g) / 1000);
