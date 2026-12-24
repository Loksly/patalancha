/**
 * La Piscina. Level 13 teaches the gates that slide: one alone and slow, then two that cross, then one
 * in the thick of a horde. It stays out of the list of levels until the world opens.
 */
import type { GateItem, Level, Op } from '../sim/types';
import { L, R, add, bomb, brush, brute, fork, gate, horde, mul, pearls, sign } from './helpers';

/** A gate that slides `amp` to each side of `x`, there and back every `period` seconds; a negative `amp` starts the other way. */
const slider = (s: number, x: number, op: Op, amp: number, period: number, extra: Partial<GateItem> = {}): GateItem => gate(s, x, op, { move: { amp, period }, ...extra });
const tube = (s: number) => ({ t: 'leap' as const, s, kind: 'tube' as const, pearls: 12, dy: -6 });

export const LEVEL_13: Level = {
  id: 13, world: 3, start: 35, length: 396, seed: 1313, stars: [113, 277],
  tips: [{ s: 58, key: 'tip.slide' }, { s: 162, key: 'tip.tube' }],
  items: [
    gate(26, L, add(30), { pair: 1301 }), gate(26, R, add(15), { pair: 1301 }),
    horde(52, 1.2, 5.4, 70),
    // One, alone and slow.
    slider(84, 0, add(40), 2.8, 6.4, { w: 4 }),
    bomb(100, 0.4, 8),
    pearls(92, 0, 8),
    horde(112, -1, 6.5, 120),
    // Two that cross: a blue one and a red one.
    slider(140, 0, add(30), 2.8, 5, { pair: 1302, w: 3.8 }), slider(142, 0, add(-15), -2.8, 5, { pair: 1302, w: 3.8 }),
    bomb(158, -2.2, 8),
    horde(164, 0, 8, 130),
    tube(184),
    pearls(210, -1.5, 8, 'wave'),
    { ...brush(222, 0), r: 0.7 },
    horde(234, 0, 7, 150),
    fork(246, 54,
      [sign('good', 'gate', 'pearls'), [
        gate(264, 0, add(30), { w: 5 }),
        pearls(270, -1, 8),
        horde(282, 0, 5, 80),
        gate(292, 0, add(25), { w: 5 }),
      ]],
      [sign('brave', 'brush', 'big'), [
        brush(260, -3.2), brush(264, 3.2),
        horde(274, 0, 8.6, 220),
        bomb(286, -2.4, 10), bomb(288, 2.4, 10),
        slider(295, 0, mul(2), 2, 5),
      ]]),
    // One in the thick of it: the horde swims over the gate as it slides.
    horde(322, 0, 8.4, 240),
    slider(318, 0, add(60), 2.8, 4.6, { w: 4 }),
    horde(354, 0, 8.6, 440),
    bomb(344, -2.4, 12), bomb(348, 0, 12),
    brute(356, 0, 200),
    pearls(372, 0, 10, 'wave'),
  ],
};
