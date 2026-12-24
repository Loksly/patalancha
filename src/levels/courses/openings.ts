/** The first ten seconds: what a course is about to be is not said here, only that it is another one. */
import { L, R, add, arm, drain, gate, gateRow, mul } from '../helpers';
import type { Track } from './kit';

export const OPENINGS: ((c: Track) => void)[] = [
  // Two quick choices.
  (c) => {
    c.sums(20);
    c.swarm(140, 0, 7);
    c.sums(26);
  },
  // A ladder of ones against a tide behind a door.
  (c) => {
    const x = c.side() < 0 ? L : R;
    c.put(...gateRow(c.s - 2, 12, 3, x, add(1)));
    c.put({ t: 'horde', s: c.s + 28, x: x === L ? 2.6 : -2.6, w: 3.6, n: c.near(220 * c.k.grime), kind: 'gunk', door: { openAt: 30 } });
    c.go(46);
    c.sums(24);
  },
  // Straight off a waterfall.
  (c) => {
    c.pearls('line', 6, 0);
    c.put(gate(c.s + 4, c.side() * 2.35, add(c.near(18))));
    c.go(14);
    c.leap();
    c.swarm(190);
  },
  // A gate that will not stand still.
  (c) => {
    c.put(gate(c.s + 6, 0, mul(2), { w: 3.4, move: { amp: 2.6, period: 3 } }));
    c.go(18);
    c.swarm(160, 0, 8);
    c.sums(22);
  },
  // A pearl run between two plugholes, with the prize at the end.
  (c) => {
    c.pearls('wave', 12, 0);
    c.put(drain(c.s + 9, -3), drain(c.s + 17, 3));
    c.go(28);
    c.put(gate(c.s, c.side() * 2.35, add(c.near(30))));
    c.go(10);
    c.swarm(170);
  },
  // A tide from the first second, and what it takes to meet it.
  (c) => {
    c.pair(arm('balloons'), add(25));
    c.swarm(280);
    c.sums(20);
  },
];
