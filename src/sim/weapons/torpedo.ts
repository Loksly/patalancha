/** Torpedo ducks: wind-up ducklings that seek out the biggest thing around and blow up on it. */
import { enemyRadius } from '../combat';
import { aimX } from '../boss/grease';
import { hitBoss } from '../boss/hit';
import { BOSS_RADIUS, vulnerable } from '../boss/state';
import { DT, EDGE } from '../constants';
import { Cause, Ev } from '../events';
import { K_BRUTE } from '../pools';
import type { Game } from '../state';
import type { Mount } from './mount';
import { around, hitBrute, open, spend } from './strike';

export const TORPEDO_POWER = 1.6, TORPEDO_PERIOD = 0.3, TORPEDO_RADIUS = 2;
const SPEED_ON = 13, TURN = 9, LIFE = 2, REACH = 24;
/** Share of the charge left over for the small fry around: they were never the point. */
const SPLASH = 1;
/** A chased boss, in `target`. */
const BOSS = -2;

/** The boss, the biggest brute, or else the toughest thing closest to the front. */
function quarry(g: Game, x: number, s: number): number {
  const e = g.enemies;
  if (g.boss && vulnerable(g.boss)) return BOSS;
  let best = -1, most = -Infinity;
  for (let i = 0; i < e.high; i++) {
    const ahead = e.s[i]! - s;
    if (!open(g, i) || ahead < 0 || ahead > REACH) continue;
    const score = (e.kind[i] === K_BRUTE ? 1e4 : 0) + e.hp[i]! * 10 - ahead - Math.abs(e.x[i]! - x) * 0.5;
    if (score > most) { most = score; best = i; }
  }
  return best;
}

export function torpedo(g: Game, m: Mount): number {
  const i = g.toys.spawn('torpedo', m.x, m.s, m.big);
  if (i < 0) return TORPEDO_PERIOD;
  const t = g.toys;
  t.life[i] = LIFE;
  t.vs[i] = SPEED_ON;
  t.vx[i] = g.ticks % 2 ? 4 : -4;
  t.radius[i] = TORPEDO_RADIUS * m.size;
  t.budget[i] = m.power * TORPEDO_POWER * TORPEDO_PERIOD;
  t.target[i] = quarry(g, m.x, m.s);
  return TORPEDO_PERIOD;
}

export function swimTorpedo(g: Game, i: number): void {
  const t = g.toys, e = g.enemies;
  let k = t.target[i]!;
  if (k >= 0 && !open(g, k)) k = t.target[i] = quarry(g, t.x[i]!, t.s[i]!);
  const at = k === BOSS && g.boss ? { x: aimX(g.boss), s: g.boss.s, r: BOSS_RADIUS[g.boss.id] } : k >= 0 ? { x: e.x[k]!, s: e.s[k]!, r: enemyRadius(g, k) } : null;
  if (at) {
    const dx = at.x - t.x[i]!, ds = at.s - t.s[i]!, d = Math.hypot(dx, ds) || 1;
    t.vx[i]! += ((dx / d) * SPEED_ON - t.vx[i]!) * TURN * DT;
    t.vs[i]! += ((ds / d) * SPEED_ON - t.vs[i]!) * TURN * DT;
  }
  t.x[i] = Math.max(-EDGE, Math.min(EDGE, t.x[i]! + t.vx[i]! * DT));
  t.s[i]! += t.vs[i]! * DT;
  const x = t.x[i]!, s = t.s[i]!;
  const hit = at && Math.hypot(at.x - x, at.s - s) < at.r + 0.4;
  if (!hit && t.t[i]! < t.life[i]!) return;
  t.alive[i] = 0;
  const r = t.radius[i]!, budget = t.budget[i]!;
  g.events.push(Ev.Burst, x, s, r, 4);
  if (hit && k === BOSS) hitBoss(g, budget, Cause.Blast, x);
  else if (hit && k >= 0 && e.kind[k] === K_BRUTE) hitBrute(g, k, budget, Cause.Shot);
  spend(g, around(g, x, s, r), budget * SPLASH, Cause.Shot);
}
