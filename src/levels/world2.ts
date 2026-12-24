/** World 2, the kitchen. Crusts, spoons that throw, and two new weapons. */
import type { Level } from '../sim/types';
import { add, arm, bomb, brute, catapult, fork, gate, gatePair, horde, mul, pearls, sign } from './helpers';

export const WORLD2: Level[] = [
  {
    // Crusts shrug off droplets: the first ones come with a bomb beside them, then a torpedo to answer the rest.
    id: 7, world: 2, start: 30, length: 392, seed: 77, stars: [127, 329],
    tips: [{ s: 34, key: 'tip.crust' }, { s: 124, key: 'tip.spoon' }],
    items: [
      ...gatePair(26, add(30), add(15)),
      horde(56, -2.4, 3.6, 14, 'crust'),
      bomb(52, -2.4, 6),
      horde(62, 1.6, 5, 180),
      ...gatePair(90, mul(2), add(30)),
      gate(104, 0, arm('torpedo'), { w: 9 }),
      horde(118, 0, 8, 260, 'gunk', { mix: { crust: 0.04 } }),
      bomb(116, 0, 8),
      catapult(142),
      pearls(166, -2, 8, 'wave'),
      horde(190, 0, 7.6, 200, 'gunk', { mix: { crust: 0.05 } }),
      fork(206, 62,
        [sign('good', 'gate', 'pearls'), [
          ...gatePair(224, add(40), add(25)),
          bomb(238, -2, 10),
          horde(244, -1.6, 5.2, 160),
          pearls(252, 0, 8),
        ]],
        [sign('brave', 'big', 'gate'), [
          horde(226, 0, 8.6, 30, 'crust'),
          bomb(222, -2.4, 8), bomb(224, 2.4, 8),
          horde(238, 0, 8.6, 220),
          bomb(242, 0, 10),
          gate(258, 0, mul(2), { w: 9 }),
        ]]),
      ...gatePair(284, add(60), mul(2)),
      brute(306, 0, 350),
      horde(322, 0, 8.6, 430, 'gunk', { mix: { crust: 0.04 } }),
      bomb(318, -2.4, 12), bomb(320, 2.4, 12),
      pearls(360, 0, 10, 'arc'),
    ],
  },
];
