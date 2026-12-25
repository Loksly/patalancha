/** La Alcantarilla, levels 19 to 23. They stay out of the list of levels until the world opens. */
import type { BlockItem, Item, Level } from '../sim/types';
import { L, R, add, arm, bomb, brute, chargeGate, fork3, gate, horde, jacuzzi, mul, pearls, pipes, role, sign, soap } from './helpers';

/** A horde of the maze: a third are Pelusas, quick to be upon whoever dawdles at a wall. */
const swift = (s: number, x: number, w: number, n: number): Item => horde(s, x, w, n, 'gunk', { mix: { fluff: 0.33 } });
/** Where the four bars of a wall of soap lie across the channel. */
const BARS = [-3.45, -1.15, 1.15, 3.45];
/** A wall of soap with one bar missing: the way round, at `gap` of the four places. */
const wall = (s: number, gap: number, hp = 60): BlockItem[] => BARS.flatMap((x, i) => (i === gap ? [] : [soap(s, x, hp)]));
/** A gate that slides `amp` to each side of `x`, there and back every `period` seconds. */
const slider = (s: number, x: number, v: number, amp: number, period: number, pair?: number): Item =>
  gate(s, x, add(v), { move: { amp, period }, w: 4, ...(pair ? { pair } : {}) });
/** A whirlpool whose rim drags towards `spin`. */
const eddy = (s: number, x: number, spin: -1 | 1): Item => ({ t: 'drain', s, x, spin, r: 2.4 });
const pair = (s: number, id: number, left: number, right: number): Item[] => [gate(s, L, add(left), { pair: id }), gate(s, R, add(right), { pair: id })];

/** Two red gates side by side, each `[from, max, droplets per step]`: whichever is shot turns. */
const reds = (s: number, id: number, a: [number, number, number], b: [number, number, number]): Item[] =>
  [chargeGate(s, L, ...a, { pair: id }), chargeGate(s, R, ...b, { pair: id })];

/** Moho: every one that is shot lets three Pringues loose. Far off they are no trouble; a bomb takes the lot. */
export const LEVEL_19: Level = {
  id: 19, world: 4, start: 48, length: 404, seed: 1919, stars: [87, 227],
  tips: [{ s: 58, key: 'tip.mold' }],
  items: [
    ...pair(26, 1901, 35, 25),
    horde(50, 0, 6, 60),
    horde(78, 0, 5, 10, 'mold'),
    bomb(96, -1, 8), horde(100, -1, 4.5, 30, 'mold'),
    gate(114, 0, arm('bubbles'), { w: 9 }),
    horde(136, 0, 8, 140, 'gunk', { mix: { mold: 0.12 } }),
    pipes(154, { dx: 4 }),
    ...pair(180, 1902, 25, 40),
    bomb(194, -2.4, 10), bomb(196, 2.4, 10),
    horde(202, 0, 8.4, 70, 'mold'),
    fork3(216, 56,
      [sign('good', 'gate', 'pearls'), [...pair(234, 1903, 30, 20), pearls(244, -1, 8), horde(252, 0, 6, 120)]],
      [sign('secret', 'mystery'), [pearls(230, 0, 24, 'wave'), pearls(246, -2, 16, 'arc'), pearls(246, 2, 16, 'arc'), gate(262, 0, add(40), { w: 9 })]],
      [sign('brave', 'big', 'gate'), [bomb(232, 0, 10), horde(236, 0, 8.6, 90, 'mold'), horde(254, 0, 8.6, 120), gate(264, 0, mul(2), { w: 9 })]]),
    ...pair(288, 1904, 30, 40),
    brute(302, 0, 170),
    horde(322, 0, 8.6, 80, 'mold'),
    bomb(318, -2.4, 12), bomb(320, 2.4, 12),
    horde(352, 0, 8.6, 400, 'gunk', { mix: { mold: 0.05 } }),
    bomb(346, 0, 12),
    pearls(380, 0, 10, 'wave'),
  ],
};

/** The soap maze: walls of bars with the gap now on one side, now on the other. Break through or go round. */
export const LEVEL_20: Level = {
  id: 20, world: 4, start: 40, length: 404, seed: 2020, stars: [78, 180],
  tips: [{ s: 40, key: 'tip.soapwall' }],
  items: [
    ...pair(24, 2001, 30, 20),
    ...wall(56, 0), swift(61, 0, 8, 110),
    ...wall(80, 3), swift(85, 0, 8, 130),
    ...wall(104, 0), swift(109, 0, 8, 140), gate(120, 0, arm('balloons'), { w: 9 }),
    ...wall(132, 3), swift(137, 0, 8.6, 160),
    ...wall(150, 0), swift(154, 0, 8.6, 120),
    bomb(156, -2.4, 10), bomb(158, 2.4, 10),
    pipes(170, { dx: -4 }),
    ...pair(196, 2002, 40, 25),
    ...wall(212, 0), swift(224, 0, 8, 150),
    fork3(236, 56,
      [sign('secret', 'mystery'), [gate(252, 0, arm('soap'), { w: 9 }), gate(262, 0, arm('soap'), { w: 9 }), swift(272, 0, 8, 150), gate(282, 0, add(65), { w: 9 })]],
      [sign('good', 'gate', 'pearls'), [...pair(254, 2003, 50, 40), pearls(264, 0, 8), swift(274, 0, 6, 100), gate(286, 0, add(25), { w: 9 })]],
      [sign('brave', 'big', 'gate'), [...wall(252, 2), ...wall(264, 1), swift(274, 0, 8.6, 220), gate(284, 0, add(105), { w: 9 })]]),
    ...wall(306, 3), swift(316, 0, 8, 150),
    ...wall(332, 0),
    brute(338, 0, 220),
    swift(356, 0, 8.6, 420),
    bomb(350, -2.4, 12), bomb(352, 2.4, 12),
    pearls(382, 0, 10, 'arc'),
  ],
};

/** The tide: one wave on the heels of the last. The Avalanche and the toy are for the second half. */
export const LEVEL_21: Level = {
  id: 21, world: 4, start: 45, length: 420, seed: 2121, stars: [114, 279],
  tips: [{ s: 28, key: 'tip.tide' }],
  items: [
    ...pair(24, 2101, 35, 25),
    horde(52, 0, 8, 120),
    horde(68, -1.5, 5.5, 110),
    bomb(78, 2, 10),
    horde(86, 1.5, 5.5, 130),
    ...pair(96, 2102, 40, 30),
    horde(108, 0, 8.6, 160, 'gunk', { mix: { fluff: 0.2 } }),
    horde(128, 0, 8.6, 170),
    bomb(132, -2.4, 10), bomb(134, 2.4, 10),
    jacuzzi(142, -1),
    horde(166, 1.5, 5.5, 120, 'mold'),
    pipes(182, { dx: 3 }),
    gate(208, L, arm('hose'), { pair: 2103 }), gate(208, R, arm('dryer'), { pair: 2103 }),
    horde(228, 0, 8.6, 200),
    fork3(240, 56,
      [sign('brave', 'big', 'gate'), [horde(258, 0, 8.6, 200), bomb(266, -2.4, 10), horde(276, 0, 8.6, 180, 'gunk', { mix: { crust: 0.06 } }), gate(288, 0, mul(2), { w: 9 })]],
      [sign('good', 'gate', 'pearls'), [...pair(258, 2104, 40, 30), horde(268, 0, 6, 120), pearls(278, 0, 8), gate(288, 0, add(25), { w: 9 })]],
      [sign('secret', 'mystery'), [jacuzzi(256, 0, 24, 8.6), horde(286, 0, 8, 70), gate(292, 0, add(25), { w: 9 })]]),
    horde(312, 0, 8.6, 220),
    bomb(310, 0, 12),
    ...pair(324, 2105, 40, 50),
    horde(340, 0, 8.6, 220),
    brute(350, 0, 260),
    horde(372, 0, 8.6, 430, 'gunk', { mix: { fluff: 0.1 } }),
    bomb(364, -2.4, 12), bomb(366, 2.4, 12),
    pearls(398, 0, 10, 'wave'),
  ],
};

/** Upside down: nearly every gate starts in the red, and turning one gives more than any blue one here. */
export const LEVEL_22: Level = {
  id: 22, world: 4, start: 40, length: 412, seed: 2222, stars: [144, 365],
  tips: [{ s: 30, key: 'tip.reverse' }],
  items: [
    ...reds(34, 2201, [-13, 45, 2], [-27, 30, 3]),
    horde(60, 0, 8, 100),
    ...reds(84, 2202, [-34, 60, 2], [-20, 40, 2]),
    horde(106, 0, 8.4, 200),
    bomb(112, -2.4, 10),
    ...reds(130, 2203, [-27, 40, 2], [-40, 70, 3]),
    horde(150, 0, 8.6, 260),
    bomb(156, 2.4, 10),
    pipes(170, { dx: -3 }),
    chargeGate(198, L, -40, 60, 3, { pair: 2204 }), gate(198, R, add(10), { pair: 2204 }),
    horde(216, 0, 8.4, 200),
    brute(222, 0, 180),
    fork3(232, 56,
      [sign('good', 'gate', 'pearls'), [...pair(250, 2205, 35, 25), pearls(260, 0, 8), horde(270, 0, 6, 120)]],
      [sign('brave', 'big', 'gate'), [chargeGate(252, 0, -40, 90, 3, { w: 6 }), horde(266, 0, 8.6, 240), bomb(272, -2.4, 10), bomb(274, 2.4, 10), chargeGate(284, 0, -20, 70, 3, { w: 6 })]],
      [sign('secret', 'mystery'), [bomb(258, -2.5, 4), bomb(259, 0, 4), bomb(260, 2.5, 4), horde(264, 0, 8.6, 200), pearls(276, 0, 20, 'wave'), gate(284, 0, add(35), { w: 9 })]]),
    ...reds(304, 2206, [-47, 60, 3], [-34, 40, 3]),
    horde(324, 0, 8.6, 260),
    bomb(330, -2.4, 12), bomb(332, 2.4, 12),
    ...reds(344, 2207, [-40, 50, 3], [-54, 80, 3]),
    horde(368, 0, 8.6, 430),
    brute(372, 0, 250),
    pearls(392, 0, 10, 'arc'),
  ],
};

export const LEVEL_23: Level = {
  id: 23, world: 4, start: 35, length: 420, seed: 2323, stars: [81, 203],
  items: [
    ...pair(24, 2301, 30, 20),
    gate(42, 0, role('fireman'), { w: 9 }),
    horde(62, 0, 8, 130),
    eddy(80, -2, 1), pearls(77, 2, 6),
    horde(96, 0, 8, 150, 'fluff'),
    gate(106, 0, role('whistle'), { w: 9 }),
    slider(120, 0, 35, 2.8, 5),
    horde(134, 0, 8.6, 240, 'gunk', { mix: { mold: 0.08, crust: 0.04 } }),
    bomb(146, -2.4, 10), bomb(148, 2.4, 10),
    brute(154, 0, 240),
    pipes(172, { dx: 4 }),
    slider(198, 0, 30, 2.8, 4.6, 2302), slider(200, 0, -20, -2.8, 4.6, 2302),
    eddy(212, 2, -1),
    horde(222, 0, 8.6, 220),
    fork3(234, 58,
      [sign('brave', 'big', 'gunk'), [eddy(252, -2, 1), horde(262, 0, 8.6, 260, 'gunk', { mix: { crust: 0.06 } }), eddy(274, 2, -1), bomb(276, -2, 10), gate(288, 0, add(125), { w: 7 })]],
      [sign('secret', 'mystery'), [gate(250, 0, arm('torpedo'), { w: 9 }), gate(260, 0, arm('torpedo'), { w: 9 }), horde(272, 0, 8.6, 200), gate(286, 0, add(50), { w: 9 })]],
      [sign('good', 'gate', 'pearls'), [...pair(252, 2303, 40, 25), pearls(262, 0, 8), horde(272, 0, 6, 110), slider(286, 0, 30, 2, 5)]]),
    horde(312, 0, 8.6, 260),
    bomb(322, -2.4, 12),
    ...pair(328, 2304, 35, 45),
    eddy(338, -2, 1),
    horde(354, 0, 8.6, 240, 'fluff'),
    brute(362, 0, 300),
    horde(380, 0, 8.6, 440, 'gunk', { mix: { mold: 0.06 } }),
    bomb(374, 2.4, 12), bomb(376, 0, 12),
    pearls(404, 0, 10, 'wave'),
  ],
};

/** El Gran Atasco. Before it, a last review: a fork of three, a geyser and any two toys. */
export const LEVEL_24: Level = {
  id: 24, world: 4, start: 45, length: 336, seed: 2424, stars: [110, 265], boss: 'clog', bossHp: 17400,
  items: [
    ...pair(24, 2401, 35, 25),
    horde(50, 0, 6.5, 120),
    horde(80, 0, 8, 150),
    bomb(88, -2.4, 10), bomb(90, 2.4, 10),
    fork3(104, 56,
      [sign('good', 'gate', 'pearls'), [...pair(122, 2402, 45, 35), pearls(132, 0, 8), horde(142, 0, 6, 120)]],
      [sign('secret', 'mystery'), [bomb(126, -2.5, 4), bomb(127, 0, 4), bomb(128, 2.5, 4), horde(132, 0, 8.6, 180), gate(152, 0, add(50), { w: 9 })]],
      [sign('brave', 'big', 'gate'), [horde(130, 0, 8.6, 220, 'gunk', { mix: { fluff: 0.45 } }), bomb(138, -2.4, 10), horde(148, 0, 8.6, 160, 'gunk', { mix: { fluff: 0.45 } }), gate(154, 0, mul(2), { w: 9 })]]),
    horde(174, 0, 8.6, 220),
    jacuzzi(188, 0, 16, 8.6),
    horde(208, 0, 8.6, 260, 'gunk', { mix: { fluff: 0.15 } }),
    ...pair(224, 2403, 35, 45),
    brute(240, 0, 220),
    horde(264, 0, 8.6, 300),
    gate(282, L, arm('hose'), { pair: 2404 }), gate(282, R, arm('torpedo'), { pair: 2404 }),
    gate(302, L, arm('soap'), { pair: 2405 }), gate(302, R, arm('balloons'), { pair: 2405 }),
  ],
};

export const WORLD4: Level[] = [LEVEL_19, LEVEL_20, LEVEL_21, LEVEL_22, LEVEL_23, LEVEL_24];
