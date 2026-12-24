/** The hair dryer: a wide, short gust that shoves the Grime back. It hardly hurts, but it buys time. */
import { enemyRadius } from '../combat';
import { hitBoss } from '../boss/hit';
import { BOSS_RADIUS } from '../boss/state';
import { DT } from '../constants';
import { Cause } from '../events';
import { K_BRUTE } from '../pools';
import type { Game } from '../state';
import type { Mount } from './mount';
import { hitBrute, open, spend } from './strike';

export const DRYER_POWER = 0.7, DRYER_RANGE = 9.5;
const PULSE = 6, SHOVE = 0.75, ON_BRUTE = 0.3;
const gust: number[] = [];

export const dryerReach = (m: { big: boolean; size: number }): number => DRYER_RANGE * m.size + (m.big ? 1.5 : 0);
export const dryerHalf = (ahead: number, m: { big: boolean; size: number }): number => 1.4 * m.size + ahead * 0.24 + (m.big ? 0.6 : 0);

export function dryer(g: Game, m: Mount): void {
  const e = g.enemies, reach = dryerReach(m), pulse = g.ticks % PULSE === 0;
  gust.length = 0;
  for (let i = 0; i < e.high; i++) {
    const ahead = e.s[i]! - m.s;
    if (ahead < -1 || ahead > reach || !open(g, i)) continue;
    const off = e.x[i]! - m.x, brute = e.kind[i] === K_BRUTE;
    if (Math.abs(off) > dryerHalf(ahead, m) + (brute ? enemyRadius(g, i) : 0)) continue;
    // Stronger near the nozzle.
    const push = SHOVE * (1 - (ahead / reach) * 0.5) * (brute ? ON_BRUTE : 1);
    e.ks[i]! += push;
    if (!brute) { e.kx[i]! += Math.sign(off) * push * 0.35; gust.push(i); }
  }
  if (!pulse) return;
  const budget = m.power * DRYER_POWER * DT * PULSE;
  gust.sort((a, b) => e.s[a]! - e.s[b]! || a - b);
  spend(g, gust, budget, Cause.Shot);
  for (let n = g.brutes.length - 1; n >= 0; n--) {
    const j = g.brutes[n]!, ahead = e.s[j]! - m.s;
    if (ahead > -1 && ahead < reach && Math.abs(e.x[j]! - m.x) < dryerHalf(ahead, m) + enemyRadius(g, j)) hitBrute(g, j, budget, Cause.Shot);
  }
  const boss = g.boss;
  if (boss && boss.mood !== 'waiting' && boss.s - BOSS_RADIUS[boss.id] - m.s < reach && Math.abs(boss.x - m.x) < 3) hitBoss(g, budget, Cause.Shot, m.x);
}
