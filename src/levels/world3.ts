/**
 * La Piscina. Level 13 teaches the gates that slide: one alone and slow, then two that cross, then one
 * in the thick of a horde.
 */
import type { GateItem, Level, Op } from '../sim/types';
import { L, R, add, arm, bomb, brush, brute, fork, gate, horde, mul, pearls, role, sign } from './helpers';

/** A gate that slides `amp` to each side of `x`, there and back every `period` seconds; a negative `amp` starts the other way. */
const slider = (s: number, x: number, op: Op, amp: number, period: number, extra: Partial<GateItem> = {}): GateItem => gate(s, x, op, { move: { amp, period }, ...extra });
/** A drain whose rim drags towards `spin`: skim it on that side to be slung across. */
const eddy = (s: number, x: number, spin: -1 | 1, r = 2.4) => ({ t: 'drain' as const, s, x, spin, r });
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
    { t: 'brush', s: 222, x: 0, r: 0.7 },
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

export const LEVEL_15: Level = {
  id: 15, world: 3, start: 35, length: 404, seed: 1515, stars: [131, 314],
  tips: [{ s: 140, key: 'tip.eddy' }],
  items: [
    gate(26, L, add(30), { pair: 1501 }), gate(26, R, add(15), { pair: 1501 }),
    horde(52, -1.2, 5.4, 70),
    // Zigzag, with the pearls marking the way through.
    { t: 'drain', s: 76, x: -2.4, r: 2.5 }, pearls(73, 2.4, 6),
    { t: 'drain', s: 92, x: 2.4, r: 2.5 }, pearls(89, -2.4, 6),
    gate(106, L, mul(2), { pair: 1502 }), gate(106, R, add(30), { pair: 1502 }),
    horde(120, 0, 8.6, 230),
    bomb(132, -2.6, 8),
    // Two eddies in a row, each rim slinging the flock at the gap past the next drain.
    eddy(150, -1.6, 1), pearls(147, 1, 4), pearls(156, 2.6, 4),
    eddy(166, -0.2, 1),
    gate(174, 3, add(35), { w: 3.4 }),
    horde(186, 0, 8.6, 250),
    brute(190, 0, 190),
    eddy(202, 1.6, -1), pearls(199, -1, 4), pearls(208, -2.6, 4),
    eddy(218, 0.2, -1),
    gate(226, -3, add(30), { w: 3.4 }),
    horde(236, 0, 8.4, 240),
    brute(240, 0, 200),
    fork(246, 54,
      [sign('good', 'gate', 'pearls'), [
        gate(264, 0, add(30), { w: 5 }),
        pearls(270, 1, 8),
        horde(282, 0, 6, 160),
        gate(292, 0, add(25), { w: 5 }),
      ]],
      [sign('brave', 'brush', 'big'), [
        eddy(262, -1.8, 1), eddy(276, 1.8, -1),
        horde(274, 0, 8.6, 200),
        bomb(286, -2.4, 10), bomb(288, 2.4, 10),
        gate(295, 0, mul(2), { w: 6 }),
      ]]),
    horde(322, 0, 8.6, 360),
    slider(318, 0, add(60), 2.8, 4.6, { w: 4 }),
    eddy(338, -2.6, 1, 2.2), eddy(342, 2.6, -1, 2.2),
    horde(360, 0, 8.6, 600),
    bomb(350, -2.4, 12), bomb(354, 0, 12),
    brute(332, 0, 160),
    brute(364, 0, 320),
    pearls(380, 0, 10, 'wave'),
  ],
};

/** The channel closes in and two Grandullones keep a side each: one of them has to go to get by. */
const narrow = (s: number, length: number, half = 2.9) => ({ t: 'narrow' as const, s, length, half });
const pair = (s: number, left: number, right: number) => [-1.85, 1.85].map((x, i) => ({ t: 'brute' as const, s, x, hp: i ? right : left, hold: true }));

export const LEVEL_16: Level = {
  id: 16, world: 3, start: 40, length: 408, seed: 1616, stars: [98, 255],
  tips: [{ s: 100, key: 'tip.narrow' }],
  items: [
    gate(26, L, add(40), { pair: 1601 }), gate(26, R, add(25), { pair: 1601 }),
    horde(52, 0, 6.5, 140),
    gate(72, L, mul(2), { pair: 1602 }), gate(72, R, add(30), { pair: 1602 }),
    bomb(96, -2, 8), bomb(100, 2, 8),
    horde(124, 0, 8.4, 300),
    // The first squeeze: an easy one and a tough one.
    narrow(140, 58),
    pearls(150, 0, 12, 'wave'),
    ...pair(178, 220, 440),
    horde(190, 0, 5, 110),
    pearls(202, 0, 8),
    slider(214, 0, add(40), 2.6, 5, { w: 4 }),
    horde(230, 0, 8.4, 270),
    fork(242, 54,
      [sign('good', 'gate', 'pearls'), [
        gate(260, 0, add(35), { w: 5 }),
        pearls(266, -1, 8),
        horde(278, 0, 6, 190),
        gate(288, 0, add(25), { w: 5 }),
      ]],
      [sign('brave', 'big'), [
        horde(268, 0, 8.6, 350),
        bomb(280, -2.4, 10), bomb(282, 2.4, 10),
        gate(290, 0, mul(2), { w: 6 }),
      ]]),
    horde(308, 0, 8.6, 320),
    // The second, and nothing easy about it.
    narrow(312, 60),
    ...pair(350, 470, 330),
    horde(362, 0, 5.6, 570),
    bomb(344, 0, 12),
    pearls(384, 0, 10, 'wave'),
  ],
};

export const LEVEL_17: Level = {
  id: 17, world: 3, start: 40, length: 420, seed: 1717, stars: [144, 381],
  blackout: [150, 344],
  tips: [{ s: 176, key: 'tip.dark' }],
  items: [
    gate(26, L, add(40), { pair: 1701 }), gate(26, R, add(25), { pair: 1701 }),
    horde(52, 0, 6.5, 110),
    gate(76, L, mul(2), { pair: 1702 }), gate(76, R, add(35), { pair: 1702 }),
    horde(108, 0, 8, 230),
    slider(134, 0, add(30), 2.6, 5, { w: 4 }),
    // In the dark: bombs beside each crowd, to see it by.
    bomb(178, -1.6, 8),
    horde(188, -1, 6, 180),
    gate(206, L, add(30), { pair: 1703 }), gate(206, R, add(15), { pair: 1703 }),
    bomb(220, 1.6, 8),
    horde(230, 1, 6.5, 35, 'crust'),
    fork(244, 54,
      [sign('good', 'gate', 'pearls'), [
        gate(262, 0, add(35), { w: 5 }),
        pearls(268, 1, 8),
        horde(280, 0, 6, 160),
        gate(290, 0, add(25), { w: 5 }),
      ]],
      [sign('brave', 'big'), [
        horde(270, 0, 8.6, 300),
        bomb(282, -2.4, 10), bomb(284, 2.4, 10),
        gate(292, 0, mul(2), { w: 6 }),
      ]]),
    bomb(308, -2, 10), bomb(312, 2, 10),
    horde(322, 0, 8.6, 35, 'crust'),
    gate(334, 0, add(40), { w: 5 }),
    // The lights come back on the last crowd, the biggest there is.
    horde(372, 0, 8.6, 690),
    bomb(362, -2.4, 12), bomb(366, 0, 12),
    brute(376, 0, 260),
    pearls(392, 0, 14, 'wave'),
  ],
};

/** A tide too fast to shoot down in time: the lifeguard's whistle wades it in treacle. Two on the brave side. */
export const LEVEL_14: Level = {
  id: 14, world: 3, start: 34, length: 404, seed: 1414, stars: [117, 297],
  tips: [{ s: 28, key: 'tip.whistle' }],
  items: [
    gate(24, L, add(30), { pair: 1401 }), gate(24, R, add(20), { pair: 1401 }),
    gate(46, 0, role('whistle'), { w: 9 }),
    horde(78, 0, 8.4, 210, 'fluff'),
    gate(100, L, mul(2), { pair: 1402 }), gate(100, R, add(30), { pair: 1402 }),
    // The one the whistle is for.
    horde(132, 0, 8.6, 480, 'fluff'),
    bomb(146, -2.4, 10), bomb(150, 2.4, 10),
    horde(158, 0, 8.4, 80),
    tube(180),
    pearls(204, 1.5, 8, 'wave'),
    slider(212, 0, add(30), 2.6, 5, { w: 4 }),
    horde(232, 0, 8.4, 240, 'fluff'),
    fork(244, 56,
      [sign('good', 'gate', 'pearls'), [
        gate(262, 0, add(35), { w: 6 }),
        pearls(268, -1, 8),
        horde(282, 0, 6, 230, 'fluff'),
        gate(292, 0, add(25), { w: 6 }),
      ]],
      [sign('brave', 'gate', 'big'), [
        gate(258, 0, role('whistle'), { w: 9 }),
        horde(274, 0, 8.6, 470, 'fluff'),
        bomb(286, -2.4, 10),
        gate(294, 0, mul(2), { w: 9 }),
      ]]),
    horde(318, 0, 8.4, 140),
    gate(330, 0, add(40), { w: 5 }),
    horde(354, 0, 8.6, 250),
    horde(366, 0, 8.6, 660, 'fluff'),
    brute(362, -1.5, 180),
    bomb(348, 2.4, 12),
    pearls(384, 0, 10, 'wave'),
  ],
};

/** A last lap of the pool (sliding gates, an eddy, a squeeze, a choice of toys) and Pelukraken at the end. */
export const LEVEL_18: Level = {
  id: 18, world: 3, start: 40, length: 384, seed: 1818, stars: [71, 174], boss: 'hairkraken', bossHp: 11200,
  items: [
    gate(26, L, add(30), { pair: 1801 }), gate(26, R, add(20), { pair: 1801 }),
    horde(52, 0, 6.5, 110),
    slider(80, 0, add(40), 2.8, 5.6, { w: 4 }),
    horde(108, -1, 6.5, 150),
    bomb(100, 1.6, 8),
    gate(132, L, mul(2), { pair: 1802 }), gate(132, R, add(30), { pair: 1802 }),
    eddy(154, -1.6, 1), pearls(151, 1, 4), pearls(160, 2.6, 4),
    horde(174, 0, 8.4, 260),
    narrow(186, 36),
    pearls(192, 0, 8),
    horde(212, 0, 5, 160),
    slider(232, 0, add(30), 2.6, 5, { w: 4 }),
    fork(244, 54,
      [sign('good', 'gate', 'pearls'), [
        gate(262, 0, add(35), { w: 5 }),
        pearls(268, 1, 8),
        horde(280, 0, 6, 160),
        gate(290, 0, add(30), { w: 5 }),
      ]],
      [sign('brave', 'big'), [
        horde(270, 0, 8.6, 300),
        bomb(282, -2.4, 10), bomb(284, 2.4, 10),
        gate(292, 0, add(210), { w: 6 }),
      ]]),
    horde(316, 0, 8.6, 300),
    bomb(312, -2.3, 12), bomb(314, 2.3, 12),
    pearls(326, 0, 8),
    gate(334, L, arm('torpedo'), { pair: 1803 }), gate(334, R, arm('hose'), { pair: 1803 }),
  ],
};

export const WORLD3: Level[] = [LEVEL_13, LEVEL_14, LEVEL_15, LEVEL_16, LEVEL_17, LEVEL_18];
