/** La Cocina, further in: the fireduck who joins the flock (10) and the fluffs that outrun everything (11). */
import type { Level } from '../sim/types';
import { L, R, add, arm, bomb, brute, catapult, chargeGate, fork, gate, horde, mul, pearls, role, sign } from './helpers';

export const KITCHEN_CREW: Level[] = [
  {
    // The first long tide is there to be shortened by the bombs from the new friend. Another waits down the brave side.
    id: 10, world: 2, start: 32, length: 396, seed: 110, stars: [104, 255],
    tips: [{ s: 26, key: 'tip.fireman' }],
    items: [
      gate(24, L, add(30), { pair: 1001 }), gate(24, R, add(20), { pair: 1001 }),
      gate(46, 0, role('fireman'), { w: 9 }),
      horde(80, 0, 8.6, 12, 'crust'),
      horde(86, 0, 8.6, 180, 'gunk', { mix: { crust: 0.04 } }),
      gate(108, L, mul(2), { pair: 1002 }), gate(108, R, add(30), { pair: 1002 }),
      horde(136, 0, 8.4, 205, 'gunk', { mix: { crust: 0.05 } }),
      bomb(134, -2.4, 10),
      catapult(166),
      pearls(190, 2, 8, 'wave'),
      horde(216, 0, 8, 220),
      fork(232, 62,
        [sign('good', 'gate', 'pearls'), [
          gate(250, 0, add(35), { w: 6 }),
          horde(264, -1.6, 5.2, 130),
          pearls(268, 2.4, 8),
          bomb(276, 2, 10),
          gate(282, 0, add(20), { w: 6 }),
        ]],
        [sign('brave', 'gate', 'big'), [
          gate(246, 0, role('fireman'), { w: 9 }),
          horde(262, 0, 8.6, 270, 'gunk', { mix: { crust: 0.07 } }),
          bomb(274, -2.4, 10),
          gate(290, 0, mul(2), { w: 9 }),
        ]]),
      gate(314, L, add(50), { pair: 1003 }), gate(314, R, arm('balloons'), { pair: 1003 }),
      horde(346, 0, 8.6, 370, 'gunk', { mix: { crust: 0.04 } }),
      brute(342, -1.5, 180),
      bomb(340, 2.4, 12),
      pearls(368, 0, 10, 'wave'),
    ],
  },
  {
    // Fluffs run ahead of the slow Grime behind them: who gets the droplets first.
    id: 11, world: 2, start: 34, length: 398, seed: 111, stars: [99, 264],
    tips: [{ s: 28, key: 'tip.fluff' }],
    items: [
      gate(24, L, add(30), { pair: 1101 }), gate(24, R, add(20), { pair: 1101 }),
      horde(62, 0, 8, 120, 'fluff'),
      gate(78, L, mul(2), { pair: 1102 }), gate(78, R, add(-15), { pair: 1102 }),
      horde(108, 0, 8.4, 260, 'fluff'),
      horde(118, 0, 8.4, 260),
      bomb(116, -2.4, 10),
      gate(136, 0, role('fireman'), { w: 9 }),
      horde(146, 0, 8.4, 50, 'fluff'),
      catapult(172),
      pearls(196, -2, 8, 'wave'),
      horde(218, 0, 8.2, 125, 'fluff'),
      horde(228, 0, 8.2, 120),
      fork(238, 62,
        [sign('good', 'gate', 'pearls'), [
          gate(256, 0, add(20), { w: 6 }),
          horde(272, -1.8, 4.6, 140, 'fluff'),
          horde(276, -1.8, 4.6, 100),
          pearls(268, 2.4, 8),
          gate(290, 0, add(25), { w: 6 }),
        ]],
        [sign('brave', 'big', 'gate'), [
          horde(266, 0, 8.6, 220, 'fluff'),
          horde(276, 0, 8.6, 240),
          bomb(272, 2.4, 10),
          chargeGate(286, 0, -10, 160, 1, { w: 9 }),
        ]]),
      gate(314, L, add(50), { pair: 1103 }), gate(314, R, add(20), { pair: 1103 }),
      horde(340, 0, 8.6, 430, 'fluff'),
      horde(354, 0, 8.6, 430),
      bomb(350, -2.4, 12), bomb(352, 2.4, 12),
      pearls(372, 0, 10, 'wave'),
    ],
  },
];
