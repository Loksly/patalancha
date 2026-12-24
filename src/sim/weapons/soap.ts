/** The bouncing soap: a slippery bar that skids from side to side, knocking over whatever it meets. */
import { enemyRadius, hitBlock, hitEnemy } from '../combat';
import { hitBoss } from '../boss/hit';
import { DT, EDGE } from '../constants';
import { Cause } from '../events';
import type { Game } from '../state';
import type { Mount } from './mount';
import { around, hitBrute, toKill, touchesBoss } from './strike';

export const SOAP_POWER = 1.65, SOAP_HITS = 12, SOAP_RADIUS = 0.7;
const SPEED_ON = 14, SPEED_ACROSS = 11, LIFE = 1.4, ON_BIG = 0.4;
/** Bars per second: as many as it takes to spend the power, within what reads on screen. */
const FEWEST = 1.5, MOST = 20;

export function soap(g: Game, m: Mount): number {
  const power = m.power * SOAP_POWER, hits = Math.round(SOAP_HITS * m.size), rate = Math.max(FEWEST, Math.min(MOST, power / hits));
  const i = g.toys.spawn('soap', m.x, m.s, m.big);
  if (i < 0) return 1 / rate;
  const t = g.toys;
  t.life[i] = LIFE;
  t.vs[i] = SPEED_ON;
  // One bar in three goes nearly straight, so that what stands dead ahead is not forever skipped.
  const slant = g.rng.next() < 1 / 3 ? 2 : SPEED_ACROSS;
  t.vx[i] = g.rng.next() < 0.5 ? slant : -slant;
  t.radius[i] = SOAP_RADIUS * m.size;
  t.hits[i] = hits;
  t.knock[i] = Math.max(1, power / rate / t.hits[i]!);
  return 1 / rate;
}

export function slideSoap(g: Game, i: number): void {
  const t = g.toys;
  t.x[i]! += t.vx[i]! * DT;
  t.s[i]! += t.vs[i]! * DT;
  if (Math.abs(t.x[i]!) > EDGE) { t.x[i] = Math.sign(t.x[i]!) * EDGE; t.vx[i] = -t.vx[i]!; }
  const x = t.x[i]!, s = t.s[i]!, r = t.radius[i]!;
  // Big things are too heavy to knock over: the bar breaks on them.
  const heavy = t.knock[i]! * t.hits[i]! * ON_BIG;
  for (const j of g.brutes) {
    if (Math.hypot(g.enemies.x[j]! - x, g.enemies.s[j]! - s) > r + enemyRadius(g, j)) continue;
    hitBrute(g, j, heavy, Cause.Shot);
    t.alive[i] = 0;
    return;
  }
  if (touchesBoss(g, x, s, r * 0.5)) {
    hitBoss(g, heavy, Cause.Shot, x);
    t.alive[i] = 0;
    return;
  }
  for (const b of g.blocks) {
    if (!b.alive || Math.hypot(b.x - x, b.s - s) > r + 0.7) continue;
    hitBlock(g, b, heavy);
    t.alive[i] = 0;
    return;
  }
  for (const j of around(g, x, s, r)) {
    if (j === t.target[i]) continue;
    hitEnemy(g, j, Math.min(t.knock[i]!, toKill(g, j, Cause.Shot)), Cause.Shot);
    t.target[i] = j;
    if (!--t.hits[i]!) { t.alive[i] = 0; return; }
  }
  if (t.t[i]! >= t.life[i]!) t.alive[i] = 0;
}
