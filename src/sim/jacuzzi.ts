/**
 * The jacuzzi: a bubbling pool in one side of the channel. Ducks in it relax and stop shooting, and in
 * return the flock grows and a patosaurio gets well. The Grime goes soft in the hot water.
 */
import { DT, TIER_HP } from './constants';
import { Ev } from './events';
import { addDucks } from './flock';
import type { Game } from './state';
import type { JacuzziItem } from './types';

export interface Bath {
  item: JacuzziItem;
  x: number; s: number;
  /** Ducks it has given so far, and the fraction of the next one. */
  gained: number; acc: number;
}

/** New ducks per second for each duck in the water: a whole flock soaked through ends a fifth bigger. */
export const BATH_GROWTH = 0.13, BATH_CAP = 60;
/** Life a patosaurio gets back each step. */
const HEAL = 2;

/** Whether a point is in the water of a pool, which is as round as its width and length allow. */
export const inBath = (bath: Bath, x: number, s: number): boolean => {
  const u = (x - bath.x) / (bath.item.w / 2), v = (s - bath.s) / (bath.item.length / 2) - 1;
  return u * u + v * v <= 1;
};

export const inAnyBath = (g: Game, x: number, s: number): boolean => {
  for (const bath of g.baths) if (inBath(bath, x, s)) return true;
  return false;
};

/** Everybody out. */
export function leaveBaths(g: Game): void {
  if (!g.flock.soak) return;
  g.bodies.bath.fill(0);
  g.flock.soak = 0;
}

export function updateBaths(g: Game): void {
  leaveBaths(g);
  const f = g.flock, b = g.bodies;
  for (const bath of g.baths) {
    if (bath.s > f.s + f.halfD + 1 || bath.s + bath.item.length < f.s - f.halfD - 1) continue;
    let wet = 0;
    for (let i = 0; i < b.count; i++) {
      if (!inBath(bath, b.x[i]!, b.s[i]!)) continue;
      b.bath[i] = 1;
      wet += b.hp[i]!;
      if (!b.tier[i]) continue;
      const better = Math.min(HEAL, TIER_HP[1] - b.hp[i]!);
      b.hp[i]! += better;
      f.n += better;
    }
    if (!wet) continue;
    f.soak = Math.min(1, wet / f.n);
    bath.acc += wet * BATH_GROWTH * DT;
    const due = Math.min(Math.floor(bath.acc), BATH_CAP - bath.gained);
    bath.acc -= Math.floor(bath.acc);
    if (due <= 0) continue;
    const got = addDucks(g, due);
    bath.gained += got;
    if (got) g.events.push(Ev.Soak, bath.x, bath.s + bath.item.length / 2, bath.gained, got);
  }
}
