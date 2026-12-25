/**
 * Bubbles: slow and short of reach. They swallow whatever they touch, armour and all, and float it away.
 * A brute does not fit, but wading through one halves its pace.
 */
import { enemyRadius, hitEnemy } from '../combat';
import { hitBoss } from '../boss/hit';
import { DT, EDGE } from '../constants';
import { Cause, Ev } from '../events';
import type { Game } from '../state';
import type { Mount } from './mount';
import { around, hitBrute, touchesBoss } from './strike';

export const BUBBLE_POWER = 0.85, BUBBLE_PERIOD = 0.3, BUBBLE_RADIUS = 0.95, BUBBLE_SLOW = 3;
const SPEED_ON = 10, LIFE = 1.2, ON_BIG = 0.85, ON_BOSS = 0.75;

export function bubbles(g: Game, m: Mount): number {
  const i = g.toys.spawn('bubbles', m.x, m.s, m.big);
  if (i < 0) return BUBBLE_PERIOD;
  const t = g.toys;
  t.life[i] = LIFE;
  t.vs[i] = SPEED_ON;
  // A fan of them: each drifts its own way.
  t.vx[i] = Math.sin(g.ticks * 0.37 + (m.big ? 2 : 0)) * 2.6;
  t.radius[i] = BUBBLE_RADIUS * m.size;
  t.budget[i] = m.power * BUBBLE_POWER * BUBBLE_PERIOD;
  return BUBBLE_PERIOD;
}

export function floatBubble(g: Game, i: number): void {
  const t = g.toys, e = g.enemies;
  t.x[i] = Math.max(-EDGE, Math.min(EDGE, t.x[i]! + t.vx[i]! * DT));
  t.s[i]! += t.vs[i]! * DT;
  const x = t.x[i]!, s = t.s[i]!, r = t.radius[i]!;
  const pop = () => { t.alive[i] = 0; g.events.push(Ev.Burst, x, s, r, 3); };
  for (const j of g.brutes) {
    if (Math.hypot(e.x[j]! - x, e.s[j]! - s) > r + enemyRadius(g, j)) continue;
    e.slow[j] = BUBBLE_SLOW;
    hitBrute(g, j, t.budget[i]! * ON_BIG, Cause.Toy);
    return pop();
  }
  if (touchesBoss(g, x, s, r * 0.5)) {
    hitBoss(g, t.budget[i]! * ON_BOSS, Cause.Toy, x);
    return pop();
  }
  for (const j of around(g, x, s, r)) {
    const d = Math.min(t.budget[i]!, e.hp[j]!);
    t.budget[i]! -= d;
    // Down the sewer a bubble floats a Moho off with everything it was about to let loose.
    hitEnemy(g, j, d, Cause.Toy, g.level.world === 4);
    if (t.budget[i]! <= 1e-6) return pop();
  }
  if (t.t[i]! >= t.life[i]!) pop();
}
