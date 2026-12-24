/** What a seed has to do for the bots before anybody is offered it. */
import type { Level } from '../../sim/types';
import { MAX_LIP_CROWD, MAX_ROUTE_GAP, playLevel, routes } from '../balance';

/** Share of random players that should win, rank by rank. */
export const CLUMSY_TARGET = [0.92, 0.78, 0.68, 0.58, 0.48, 0.4, 0.32, 0.24] as const;
/** How far one course may be from the target of its rank: [below, above]. The first rank forgives more than it asks. */
const BAND = [[0.12, 0.1], [0.2, 0.2], [0.2, 0.2], [0.2, 0.2], [0.2, 0.2], [0.2, 0.2], [0.24, 0.2], [0.18, 0.2]] as const;
/** Random players per course, shared out between the sides of its fork. */
export const WANDERERS = 12;
/** How much worse the calm side may do than the brave one, in wins: less is just luck. */
const DRAW = 1;
export const SECONDS = [39, 53] as const;

export interface Verdict {
  ok: boolean;
  why: string;
  stars: [number, number];
  /** Random players that won, and how many played. */
  wins: number; played: number;
  seconds: number; ducks: number;
}

export function judge(level: Level, rank: number): Verdict {
  const v: Verdict = { ok: false, why: '', stars: [0, 0], wins: 0, played: 0, seconds: 0, ducks: 0 };
  const fail = (why: string): Verdict => ({ ...v, why });
  const sides = routes(level);
  const experts = [];
  for (const route of sides) {
    const r = playLevel(level, 'expert', 1, undefined, route);
    if (!r.won) return fail('expert loses');
    if (r.seconds < SECONDS[0] || r.seconds > SECONDS[1]) return fail('length');
    if (r.tide < 250) return fail('no tide');
    if (r.lull > 3) return fail('lull');
    if (r.lip > MAX_LIP_CROWD) return fail('crowded leap');
    experts.push(r);
  }
  const ducks = experts.map((r) => r.ducks), least = Math.min(...ducks), most = Math.max(...ducks);
  v.seconds = Math.max(...experts.map((r) => r.seconds));
  v.ducks = least;
  if (least < 40) return fail('too thin');
  if (1 - least / most >= MAX_ROUTE_GAP) return fail('paths apart');
  if (playLevel(level, 'idle').won) return fail('standing still wins');

  const brave = level.items.flatMap((i) => (i.t === 'fork' ? [i.signs.findIndex((s) => s.tone === 'brave')] : []))[0] ?? -1;
  const target = CLUMSY_TARGET[rank]!, [under, over] = BAND[rank]!;
  const low = Math.ceil((target - under) * WANDERERS), high = Math.floor((target + over) * WANDERERS);
  const won = [0, 0], each = Math.ceil(WANDERERS / sides.length);
  for (let i = 0; i < each; i++) {
    for (const route of sides) {
      if (playLevel(level, 'clumsy', i + 1, undefined, brave < 0 ? undefined : route).won) { won[route]!++; v.wins++; }
      v.played++;
    }
    if (v.wins > high) return fail('too easy');
    if (v.wins + (WANDERERS - v.played) < low) return fail('too hard');
  }
  if (brave >= 0 && won[1 - brave]! < won[brave]! - DRAW) return fail('calm path harder');

  const first = Math.round(least * 0.45);
  let third = Math.round(least * 0.9);
  if (brave >= 0) {
    const bold = ducks[brave]!, calm = ducks[1 - brave]!;
    // Out of reach of the calm side when the brave one leaves room for that.
    if (bold * 0.92 > calm) third = Math.round((calm + bold * 0.92) / 2);
  }
  v.stars = [first, Math.max(first + 1, third)];
  v.ok = true;
  return v;
}
