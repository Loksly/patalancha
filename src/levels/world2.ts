/** World 2, the kitchen. Crusts, spoons that throw, gates that grow, scourers and two new weapons. */
import type { Level } from '../sim/types';
import { L, R, add, arm, bomb, box, brush, brute, catapult, chargeGate, fork, gate, gatePair, horde, jacuzzi, mul, pearls, sign } from './helpers';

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
  {
    // Gates that grow while they are shot: what the droplets go into is the whole question.
    id: 8, world: 2, start: 30, length: 394, seed: 88, stars: [135, 317],
    tips: [{ s: 14, key: 'tip.charge' }, { s: 92, key: 'tip.dryer' }],
    items: [
      // The lesson: a red gate to turn blue, or a safe +10 beside it. Pairs of their own, not to move the numbers of older ghosts.
      chargeGate(36, L, -10, 40, 3, { pair: 801 }), gate(36, R, add(10), { pair: 801 }),
      horde(62, 0, 7.5, 180),
      gate(90, L, mul(2), { pair: 802 }), gate(90, R, add(30), { pair: 802 }),
      gate(104, 0, arm('dryer'), { w: 9 }),
      horde(122, 0, 8, 260),
      bomb(126, -2.2, 8),
      // Grow it on the left and the right-hand crowd walks in untouched.
      chargeGate(148, L, -20, 60, 2),
      horde(152, R, 4.2, 150),
      catapult(168),
      pearls(192, 2, 8, 'wave'),
      horde(218, 0, 8, 240),
      fork(232, 62,
        [sign('good', 'gate'), [
          chargeGate(252, 0, -5, 60, 3, { w: 6 }),
          horde(264, -2, 4.4, 130),
          bomb(270, 2, 10),
          gate(280, 0, add(10), { w: 6 }),
        ]],
        [sign('brave', 'big', 'gate'), [
          horde(250, 0, 8.6, 300),
          bomb(254, -2.4, 10), bomb(256, 2.4, 10),
          chargeGate(272, 0, -30, 120, 2, { w: 9 }),
          brute(284, 0, 220),
          gate(290, 0, add(30), { w: 9 }),
        ]]),
      // The finish: one enormous gate to fill while the door still holds the tide.
      chargeGate(316, 0, -40, 120, 2, { w: 9 }),
      horde(346, 0, 8.4, 450, 'gunk', { door: { openAt: 318 } }),
      bomb(342, -2.3, 12), bomb(344, 2.3, 12),
      pearls(364, 0, 10, 'wave'),
    ],
  },
  {
    // Scourers that scratch, and a pot on a slow simmer: rest in it, or cook whatever is in it.
    id: 9, world: 2, start: 32, length: 398, seed: 99, stars: [149, 394],
    tips: [{ s: 24, key: 'tip.brush' }, { s: 96, key: 'tip.pot' }],
    items: [
      gate(26, L, add(50), { pair: 911 }), gate(26, R, add(30), { pair: 911 }),
      brush(52, -3.4), brush(66, 3.4),
      pearls(50, 0, 14),
      horde(80, 0, 7.5, 90),
      gate(98, L, mul(2), { pair: 912 }), gate(98, R, add(30), { pair: 912 }),
      // To soak, with a tide coming head on.
      jacuzzi(112, L),
      horde(144, 0, 8.6, 220),
      catapult(164),
      pearls(188, -2, 8, 'wave'),
      horde(214, 0, 8, 150),
      fork(228, 62,
        [sign('good', 'gate', 'pearls'), [
          gate(248, 0, add(30), { w: 5 }),
          brush(256, -3.4),
          pearls(256, 1, 8),
          horde(270, 0, 5, 80),
          brush(274, 3.4),
          gate(282, 0, add(30), { w: 5 }),
        ]],
        [sign('brave', 'brush', 'big'), [
          brush(246, -3.2), brush(250, 3.2),
          horde(258, 0, 8.6, 280),
          bomb(272, -2.4, 10), bomb(274, 2.4, 10),
          gate(284, 0, mul(2), { w: 9 }),
        ]]),
      // The surprise: the pot is already taken. Cooked Grime goes twice as fast.
      jacuzzi(300, R),
      horde(303, R, 4, 140),
      gate(304, L, add(40)),
      // The finish: a gauntlet of scourers with the last crowd behind it.
      brush(328, -2.8), brush(338, 2.8),
      box(334, -3, 25, { t: 'pearls', n: 20 }),
      horde(354, 0, 8.6, 400, 'gunk'),
      brute(350, 1.5, 200),
      bomb(348, -2.4, 12),
      pearls(372, 0, 10, 'wave'),
    ],
  },
];
