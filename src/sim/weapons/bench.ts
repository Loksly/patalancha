/**
 * The testing tank: a flock that stands still and fires at Grime of one shape, put back as fast as it falls.
 * The damage done per second says what a toy is worth against that shape, next to plain droplets.
 */
import { moveBullets } from '../combat';
import { DT } from '../constants';
import { layout, placeBodies } from '../flock';
import { K_BRUTE, K_CRUST, K_GUNK, KIND_HP } from '../pools';
import { shoot } from '../shooting';
import { createGame, type Game } from '../state';
import type { Level } from '../types';
import { moveEnemies } from '../world';
import { moveToys } from './index';
import type { WeaponId } from './state';

export const SCENES = ['wide', 'pack', 'file', 'close', 'crust', 'brute', 'boss'] as const;
export type Scene = (typeof SCENES)[number];
export interface Rig { ducks?: number; level?: 1 | 2; seconds?: number }

interface Spot { x: number; s: number; kind: number }
const TOUGH = 1e7;

function spots(scene: Scene): Spot[] {
  const out: Spot[] = [], put = (x: number, s: number, kind: number = K_GUNK) => out.push({ x, s, kind });
  const grid = (x: number, s: number, cols: number, rows: number, gap: number, kind: number = K_GUNK) => {
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) put(x + (c - (cols - 1) / 2) * gap + (r % 2) * gap * 0.3, s + r * gap, kind);
  };
  if (scene === 'wide') grid(0, 7, 11, 9, 0.8);
  else if (scene === 'pack') grid(0, 10, 9, 14, 0.42);
  else if (scene === 'file') grid(0, 6, 1, 24, 0.5);
  else if (scene === 'close') grid(0, 3, 7, 4, 0.55);
  else if (scene === 'crust') grid(0, 7, 6, 5, 0.6, K_CRUST);
  else if (scene === 'brute') put(0, 9, K_BRUTE);
  return out;
}

export function tank(scene: Scene | 'rush', ducks: number): Game {
  const level = { id: 0, seed: 7, length: 1000, start: ducks, items: [], stars: [1, 2], ...(scene === 'boss' ? { boss: 'plug' as const, length: 9 } : {}) } as unknown as Level;
  const g = createGame(level);
  if (g.boss) Object.assign(g.boss, { mood: 'idle', s: 9, x: 0, hp: TOUGH, max: TOUGH });
  return g;
}

const spawnAt = (g: Game, p: Spot): number => {
  const i = g.enemies.spawn(p.kind, p.x, p.s, p.kind === K_BRUTE ? TOUGH : KIND_HP[p.kind]!, 0, -1);
  if (p.kind === K_BRUTE) g.brutes.push(i);
  return i;
};

function frame(g: Game, weapon: WeaponId | null, level: 1 | 2): void {
  const e = g.enemies;
  g.ticks++;
  g.events.clear();
  g.weapon.id = weapon;
  g.weapon.level = level;
  g.weapon.time = 12;
  layout(g);
  placeBodies(g);
  g.grid.clear();
  for (let i = 0; i < e.high; i++) if (e.alive[i] && e.kind[i] !== K_BRUTE) g.grid.insert(i, e.x[i]!, e.s[i]!);
  shoot(g);
  moveBullets(g);
  moveToys(g);
}

/** Damage per second, with the flock either still in the middle or swept from side to side. */
function measure(scene: Scene, weapon: WeaponId | null, sweep: number, { ducks = 60, level = 1, seconds = 8 }: Rig): number {
  const g = tank(scene, ducks), e = g.enemies, places = spots(scene), ids = places.map((p) => spawnAt(g, p));
  const hp = ids.map((i) => e.hp[i]!);
  let done = 0;
  for (let t = 0; t < seconds / DT; t++) {
    g.flock.x = Math.sin(t * DT * 2.2) * sweep;
    const boss = g.boss?.hp ?? 0;
    frame(g, weapon, level);
    done += boss - (g.boss?.hp ?? 0);
    ids.forEach((i, k) => {
      const gone = !e.alive[i] || (e.x[i] !== Math.fround(places[k]!.x));
      done += hp[k]! - (gone ? 0 : e.hp[i]!);
      if (gone) ids[k] = i = spawnAt(g, places[k]!);
      e.ks[i] = e.kx[i] = 0;
      hp[k] = e.hp[i]!;
    });
  }
  return done / seconds;
}

/** The best a player would get: holding still or sweeping. */
export const throughput = (scene: Scene, weapon: WeaponId | null, rig: Rig = {}): number =>
  Math.max(measure(scene, weapon, 0, rig), scene === 'brute' || scene === 'boss' || scene === 'file' ? 0 : measure(scene, weapon, 3, rig));

/** Seconds a charging horde takes to reach the ducks. */
export function holdOff(weapon: WeaponId | null, { ducks = 60, level = 1 }: Rig = {}): number {
  const g = tank('rush', ducks), e = g.enemies;
  for (let i = 0; i < 1400; i++) {
    const j = e.spawn(K_GUNK, ((i % 14) - 6.5) * 0.62, 9 + Math.floor(i / 14) * 0.4, 1, i, -1);
    e.awake[j] = 1;
  }
  for (let t = 1; t < 20 / DT; t++) {
    frame(g, weapon, level);
    moveEnemies(g);
    for (let i = 0; i < e.high; i++) if (e.alive[i] && e.s[i]! < g.flock.halfD + 0.3) return t * DT;
  }
  return 20;
}

/** How many times as good as droplets a toy is in a scene. */
export const worth = (scene: Scene, weapon: WeaponId, rig: Rig = {}): number =>
  throughput(scene, weapon, rig) / throughput(scene, null, rig);
