/** How a toy hurts: a budget of damage shared out, so that what it can do is easy to weigh against droplets. */
import { chargeGate, enemyRadius, hitBlock, hitEnemy } from '../combat';
import { bossInWay, hitBoss } from '../boss/hit';
import { BOSS_RADIUS } from '../boss/state';
import { Cause, Ev } from '../events';
import { K_BRUTE, K_CRUST, KIND_RADIUS } from '../pools';
import type { Game } from '../state';

/** Damage to ask for so that enemy `j` loses all the life it has left. */
export const toKill = (g: Game, j: number, cause: Cause): number =>
  cause === Cause.Shot && g.enemies.kind[j] === K_CRUST ? Math.max(0.5, g.enemies.hp[j]! * 2) : g.enemies.hp[j]!;

/** Whether anything may be done to enemy `j`: it is there and no door stands in front of it. */
export const open = (g: Game, j: number): boolean => !!g.enemies.alive[j] && g.enemies.door[j]! < 0;

const list: number[] = [];

/** Small enemies within `radius` of a point, nearest first. The list is reused: read it before asking again. */
export function around(g: Game, x: number, s: number, radius: number): number[] {
  const e = g.enemies, n = g.grid.query(x, s, radius + 0.4, radius + 0.4, g.scratch);
  list.length = 0;
  for (let k = 0; k < n; k++) {
    const j = g.scratch[k]!;
    if (open(g, j) && e.kind[j] !== K_BRUTE && Math.hypot(e.x[j]! - x, e.s[j]! - s) < radius + KIND_RADIUS[e.kind[j]!]!) list.push(j);
  }
  const far = (j: number) => (e.x[j]! - x) ** 2 + (e.s[j]! - s) ** 2;
  return list.sort((a, b) => far(a) - far(b) || a - b);
}

/** Spends `budget` on the small enemies of `targets`, in order, and returns what is left. */
export function spend(g: Game, targets: readonly number[], budget: number, cause: Cause): number {
  for (const j of targets) {
    if (budget <= 1e-6) break;
    if (!g.enemies.alive[j]) continue;
    const d = Math.min(budget, toKill(g, j, cause));
    budget -= d;
    hitEnemy(g, j, d, cause);
  }
  return budget;
}

export function hitBrute(g: Game, j: number, damage: number, cause: Cause): void {
  if (!g.enemies.alive[j] || damage <= 0) return;
  g.events.push(Ev.Hit, g.enemies.x[j]!, g.enemies.s[j]!, damage, Cause.Shot, 0);
  hitEnemy(g, j, damage, cause);
}

export const touchesBoss = (g: Game, x: number, s: number, radius: number): boolean =>
  !!g.boss && (bossInWay(g.boss, x, s) || (g.boss.mood !== 'waiting' && Math.hypot(g.boss.x - x, g.boss.s - s) < radius + BOSS_RADIUS[g.boss.id] * 0.7));

/**
 * A burst: each big thing in reach takes `perBig` of the budget, the small ones share the whole of it, and
 * boxes, soap, bombs and charge gates feel it too.
 */
export function burst(g: Game, x: number, s: number, radius: number, budget: number, perBig: number, cause: Cause): void {
  const e = g.enemies, big = budget * perBig;
  for (let n = g.brutes.length - 1; n >= 0; n--) {
    const j = g.brutes[n]!;
    if (Math.hypot(e.x[j]! - x, e.s[j]! - s) < radius + enemyRadius(g, j) * 0.7) hitBrute(g, j, big, cause);
  }
  if (touchesBoss(g, x, s, radius)) hitBoss(g, big, cause, x);
  spend(g, around(g, x, s, radius), budget, cause);
  for (const b of g.blocks) if (b.alive && Math.hypot(b.x - x, b.s - s) < radius + 0.8) hitBlock(g, b, big);
  for (const gate of g.gates) {
    const c = gate.item.charge;
    if (c && Math.abs(gate.s - s) < radius && Math.abs(gate.x - x) < gate.item.w / 2) chargeGate(g, gate, big / c.per);
  }
}
