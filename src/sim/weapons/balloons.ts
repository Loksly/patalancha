/** Water balloons: lobbed over whatever is near, they burst far off and soak everything close together. */
import { DT } from '../constants';
import { Cause, Ev } from '../events';
import { K_BRUTE } from '../pools';
import type { Game } from '../state';
import type { Mount } from './mount';
import { burst, open } from './strike';

export const BALLOON_POWER = 1.6, BALLOON_PERIOD = 0.55, BALLOON_RADIUS = 2.2, BALLOON_FLIGHT = 0.7;
/** Share of a balloon's water that one big thing takes. */
const ON_BIG = 0.45;
/** It cannot drop any nearer than this, and reaches no further than that. */
const NEAR = 7, FAR = 18, AIM = 11;

/** The thickest spot within reach and roughly in line, or plain ahead. */
function aim(g: Game, x: number, s: number): [number, number] {
  const e = g.enemies;
  for (const j of g.brutes) if (e.s[j]! - s > NEAR - 2 && e.s[j]! - s < FAR && Math.abs(e.x[j]! - x) < 3) return [e.x[j]!, e.s[j]!];
  let best = -1, most = 0, seen = 0;
  for (let i = 0; i < e.high; i++) {
    const ahead = e.s[i]! - s;
    if (!open(g, i) || e.kind[i] === K_BRUTE || ahead < NEAR || ahead > FAR || Math.abs(e.x[i]! - x) > 3 || seen++ % 5) continue;
    const n = g.grid.query(e.x[i]!, e.s[i]!, 1.5, 1.5, g.scratch);
    if (n > most) { most = n; best = i; }
  }
  if (best >= 0) return [e.x[best]!, e.s[best]!];
  if (g.boss && g.boss.mood !== 'waiting' && g.boss.s - s < FAR) return [g.boss.x, g.boss.s - 2];
  return [x, s + AIM];
}

export function balloons(g: Game, m: Mount): number {
  const i = g.toys.spawn('balloons', m.x, m.s, m.big);
  if (i < 0) return BALLOON_PERIOD;
  const t = g.toys, [x, s] = aim(g, m.x, m.s);
  t.life[i] = BALLOON_FLIGHT;
  t.vx[i] = (x - m.x) / BALLOON_FLIGHT;
  t.vs[i] = (s - m.s) / BALLOON_FLIGHT;
  t.radius[i] = BALLOON_RADIUS * m.size;
  t.budget[i] = m.power * BALLOON_POWER * BALLOON_PERIOD;
  return BALLOON_PERIOD;
}

export function flyBalloon(g: Game, i: number): void {
  const t = g.toys;
  t.x[i]! += t.vx[i]! * DT;
  t.s[i]! += t.vs[i]! * DT;
  if (t.t[i]! < t.life[i]!) return;
  t.alive[i] = 0;
  g.events.push(Ev.Burst, t.x[i]!, t.s[i]!, t.radius[i]!, 0);
  burst(g, t.x[i]!, t.s[i]!, t.radius[i]!, t.budget[i]!, ON_BIG, Cause.Shot);
}
