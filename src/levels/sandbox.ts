/** Development only: everything at once, to look at it and to measure it. `?level=sandbox` or `?level=crowd`. */
import type { Level } from '../sim/types';
import { L, R, add, box, brush, brute, drain, gate, gatePair, horde, mul, role, soap, up } from './helpers';

export const SANDBOX: Level = {
  id: 90, world: 1, start: 45, length: 420, seed: 7, stars: [50, 100],
  items: [
    gate(8, 0, role('fireman'), { w: 9 }), gate(12, 0, role('umbrella'), { w: 9 }), gate(16, 0, role('whistle'), { w: 9 }),
    gate(20, 0, role('fireman'), { w: 9 }), gate(24, 0, role('umbrella'), { w: 9 }),
    ...gatePair(46, up('damage'), up('pierce')),
    gate(64, L, add(-15), { charge: { per: 2, max: 30 } }), gate(64, R, mul(3), { move: { amp: 1.4, period: 3 } }),
    soap(88, -2.4, 40), box(90, 2.2, 40, { t: 'ducks', n: 30 }),
    drain(108, -2), brush(112, 2.2),
    horde(140, 0, 8, 200, 'gunk', { mix: { fluff: 0.15, crust: 0.08, mold: 0.08 }, door: { openAt: 112 } }),
    brute(210, 0, 600),
    ...gatePair(230, add(400), add(1500)),
    horde(285, 0, 8.4, 700),
  ],
};

/** The performance budget case: a big flock facing well over 700 Grime at once. */
export const CROWD: Level = {
  id: 91, world: 1, start: 1500, length: 900, seed: 8, stars: [50, 100],
  items: [horde(30, 0, 8.6, 500, 'gunk', { door: { openAt: 1e6 } }), horde(75, 0, 8.6, 400, 'gunk', { mix: { fluff: 0.2, crust: 0.05, mold: 0.05 }, door: { openAt: 1e6 } })],
};
