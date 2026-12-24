/** The hose: a straight jet that goes through everything, but only as wide as itself. */
import { chargeGate, enemyRadius, hitBlock } from '../combat';
import { hitBoss } from '../boss/hit';
import { BOSS_RADIUS } from '../boss/state';
import { DT } from '../constants';
import { Cause } from '../events';
import { K_BRUTE, KIND_RADIUS } from '../pools';
import type { Game } from '../state';
import type { Mount } from './mount';
import { hitBrute, open, spend } from './strike';

export const HOSE_POWER = 1.6, HOSE_WIDTH = 0.55, HOSE_RANGE = 17;
/** Small fry get splashed aside rather than hosed: only this much of the jet counts on them. */
const ON_SMALL = 0.45;
/** The jet bites in pulses, this many steps apart. */
const PULSE = 6;
const line: number[] = [];

/** Where the jet of a mount ends: at the reach of the hose, or short of it at a closed door. */
export function hoseEnd(g: Game, x: number, from: number): number {
  let end = from + HOSE_RANGE * g.flock.range * g.mods.range;
  for (const h of g.hordes) {
    const door = h.item.door ? h.item.s - 0.8 : 0;
    if (h.item.door && !h.open && door > from && door < end && Math.abs(x - h.item.x) < h.item.w / 2 + 0.2) end = door;
  }
  return end;
}

/** A patosaurio carries two jets side by side. */
export const hoseSpread = (m: { big: boolean }): number[] => (m.big ? [-0.75, 0.75] : [0]);

export function hose(g: Game, m: Mount): void {
  if (g.ticks % PULSE) return;
  const e = g.enemies, spread = hoseSpread(m), budget = (m.power * HOSE_POWER * DT * PULSE) / spread.length, half = HOSE_WIDTH * m.size;
  for (const off of spread) {
    const x = m.x + off, end = hoseEnd(g, x, m.s), mid = (m.s + end) / 2;
    const n = g.grid.query(x, mid, half + 0.4, (end - m.s) / 2, g.scratch);
    line.length = 0;
    for (let k = 0; k < n; k++) {
      const j = g.scratch[k]!;
      if (open(g, j) && e.kind[j] !== K_BRUTE && e.s[j]! > m.s - 0.5 && e.s[j]! < end && Math.abs(e.x[j]! - x) < half + KIND_RADIUS[e.kind[j]!]!) line.push(j);
    }
    line.sort((a, b) => e.s[a]! - e.s[b]! || a - b);
    spend(g, line, budget * ON_SMALL, Cause.Shot);
    for (let b = g.brutes.length - 1; b >= 0; b--) {
      const j = g.brutes[b]!;
      if (e.s[j]! > m.s - 1 && e.s[j]! < end && Math.abs(e.x[j]! - x) < half + enemyRadius(g, j)) hitBrute(g, j, budget, Cause.Shot);
    }
    const boss = g.boss;
    if (boss && boss.mood !== 'waiting' && boss.s > m.s && boss.s - BOSS_RADIUS[boss.id] < end && Math.abs(boss.x - x) < half + BOSS_RADIUS[boss.id] * 0.8) hitBoss(g, budget, Cause.Shot, x);
    for (const b of g.blocks) if (b.alive && b.s > m.s && b.s < end && Math.abs(b.x - x) < half + 0.85) hitBlock(g, b, budget);
    for (const gate of g.gates) {
      const c = gate.item.charge;
      if (c && gate.s > m.s && gate.s < end && Math.abs(x - gate.x) < gate.item.w / 2) chargeGate(g, gate, budget / c.per);
    }
  }
}
