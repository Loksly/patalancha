/**
 * Level 12: a last run through what the kitchen has taught, and Chef Grasa at the end of it. It stays out
 * of the list of levels until 10 and 11 exist, as nothing could unlock it.
 */
import type { Level } from '../sim/types';
import { L, R, add, arm, bomb, brush, brute, catapult, chargeGate, fork, gate, horde, mul, pearls, sign } from './helpers';

export const KITCHEN_BOSS: Level = {
  id: 12, world: 2, start: 40, length: 366, seed: 1212, stars: [171, 382], boss: 'grease', bossHp: 10400,
  tips: [{ s: 4, key: 'tip.chef' }, { s: 316, key: 'tip.lid' }],
  items: [
    gate(26, L, add(30), { pair: 1201 }), gate(26, R, add(20), { pair: 1201 }),
    horde(52, -2, 4.4, 8, 'crust'),
    bomb(48, -2, 6),
    horde(58, 1.4, 5.4, 100),
    chargeGate(82, L, -10, 40, 3, { pair: 1202 }), gate(82, R, add(10), { pair: 1202 }),
    horde(108, 0, 8, 140, 'gunk', { mix: { crust: 0.04 } }),
    bomb(112, 0, 8),
    brush(132, -3.2), brush(144, 3.2),
    pearls(130, 0, 12),
    catapult(160),
    pearls(182, 2, 8, 'wave'),
    fork(196, 56,
      [sign('good', 'gate', 'pearls'), [
        gate(214, 0, add(30), { w: 5 }),
        pearls(220, -1, 8),
        horde(232, 0, 4.6, 80),
        gate(244, 0, add(20), { w: 5 }),
      ]],
      [sign('brave', 'brush', 'big'), [
        brush(212, -3.2), brush(216, 3.2),
        horde(226, 0, 8.6, 190, 'gunk', { mix: { crust: 0.04 } }),
        bomb(238, -2.4, 10), bomb(240, 2.4, 10),
        gate(248, 0, mul(2), { w: 9 }),
      ]]),
    gate(272, L, mul(2), { pair: 1203 }), gate(272, R, add(40), { pair: 1203 }),
    horde(296, 0, 8.4, 280),
    bomb(292, -2.3, 12), bomb(294, 2.3, 12),
    brute(312, 0, 180),
    pearls(318, 0, 8),
    gate(332, L, arm('torpedo'), { pair: 1204 }), gate(332, R, arm('hose'), { pair: 1204 }),
  ],
};
