/**
 * La Piscina's courses: gates that slide, eddies, El Tubo and the lifeguard's whistle. Deterministic and,
 * once approved, frozen like the classic ones: a change of content needs a new range of seeds.
 */
import { Rng } from '../../sim/rng';
import { LEAP_SPAN } from '../../sim/spans';
import type { GateItem, Level, Op } from '../../sim/types';
import { courseId } from '../courses/build';
import { EXTRAS, EXTRA_FROM } from '../courses/extras';
import { bombField, brutePack, slalomTide } from '../courses/finales';
import { depth, knobs, Track } from '../courses/kit';
import { add, arm, brush, gate, mul, role, sign } from '../helpers';

const POOL = EXTRAS[0]!;
const RUNOUT = 14;

/** A gate that slides `amp` to each side of `x`; a negative `amp` starts the other way. */
const slider = (c: Track, x: number, op: Op, amp: number, period: number, extra: Partial<GateItem> = {}, ahead = 0): void => {
  c.put(gate(c.s + ahead, x, op, { move: { amp, period }, w: 4, ...extra }));
};
/** Two sliding gates that cross, one worth having and one not. */
const cross = (c: Track, good = 30): void => {
  const flip = c.side(), pair = 7000 + Math.round(c.s);
  slider(c, 0, add(c.near(good)), 2.8 * flip, 5, { pair, w: 3.8 });
  slider(c, 0, add(-c.near(good * 0.5)), -2.8 * flip, 5, { pair, w: 3.8 }, 2);
  c.go(18);
};
/** A drain whose rim drags towards `spin`, with the pearls that show which side to skim. */
const eddy = (c: Track, x: number, spin: -1 | 1): void => {
  c.put({ t: 'drain', s: c.s + 4, x, spin, r: 2.4 });
  c.pearls('line', 4, x + spin * 2.6);
  c.go(c.k.rank > 6 ? 14 : 16);
};
const eddies = (c: Track, n: number): void => {
  let x = c.side() * 1.6;
  for (let i = 0; i < n; i++, x = -x) eddy(c, x, x < 0 ? 1 : -1);
};
/** El Tubo: nothing else may stand between its mouth and its end. */
const tube = (c: Track): void => {
  c.put({ t: 'leap', s: c.s, kind: 'tube', pearls: 12, dy: -6 });
  c.go(LEAP_SPAN.tube + 5);
};
/** The whistle, for whoever takes it, and the soft Grime it wades in treacle. */
const whistle = (c: Track): void => { c.put(gate(c.s + 4, 0, role('whistle'), { w: 9 })); c.go(16); };
const fluff = (c: Track, n: number, w = 8.4, x = 0): void => c.swarm(n, x, w, {}, true, 'fluff');

const OPENINGS: ((c: Track) => void)[] = [
  // One gate, sliding, over a little Grime.
  (c) => {
    c.sums(22);
    slider(c, 0, add(c.near(34)), 2.8, 6, {}, 6);
    c.go(16);
    c.swarm(140, 0, 7);
  },
  // A tide from the first second.
  (c) => {
    c.pair(arm('balloons'), add(25));
    c.swarm(240);
    c.sums(22);
  },
  // Round an eddy and on.
  (c) => {
    c.sums(24);
    eddy(c, c.side() * 1.4, 1);
    c.swarm(180);
    c.sums(24);
  },
];

const BODIES: Record<string, (c: Track) => void> = {
  doors: (c) => {
    cross(c);
    c.swarm(230);
    slider(c, 0, add(c.near(50)), 2.8, 4.6, {}, 10);
    c.swarm(220);
    c.leap();
    c.sums(40);
    c.fork(
      [sign('good', 'gate', 'pearls'), () => { c.sums(34); c.swarm(170, c.side() * 1.8, 4.8); c.sums(36); }],
      [sign('brave', 'big', 'gate'), () => { cross(c, 40); c.swarm(280); slider(c, 0, mul(2), 2, 5, {}, 6); c.go(16); }],
    );
    c.sums(44);
    // The finale: a tide with a gate sliding through the thick of it.
    c.clear();
    const at = c.s + 6, n = c.k.finale;
    c.put(gate(at + depth(n, 8.4) * 0.4, 0, add(c.near(60)), { move: { amp: 2.8, period: 4.4 }, w: 4 }));
    c.swarm(n, 0, 8.4, {}, false);
  },
  eddies: (c) => {
    eddies(c, 2);
    c.swarm(240);
    c.sums(36);
    c.leap();
    c.sums(40);
    eddies(c, 2);
    c.fork(
      [sign('good', 'gate', 'pearls'), () => { c.sums(34); c.swarm(180, c.side() * 1.8, 4.8); c.sums(36); }],
      [sign('brave', 'brush', 'big'), () => { eddies(c, 1); c.swarm(300); c.put(gate(c.s, c.side() * 2.35, mul(2))); c.go(10); }],
    );
    bombField(c);
  },
  tube: (c) => {
    c.swarm(225);
    c.sums(34);
    tube(c);
    c.sums(32);
    slider(c, 0, add(c.near(34)), 2.6, 5, {}, 6);
    c.swarm(200);
    c.fork(
      [sign('good', 'gate'), () => { c.sums(34); c.swarm(180); c.sums(34); }],
      [sign('brave', 'big'), () => { c.big(0.4, -2); c.big(0.4, 2); c.swarm(230); c.put(gate(c.s, c.side() * 2.35, mul(2))); c.go(10); }],
    );
    c.weapons('hose', 'torpedo');
    tube(c);
    c.sums(46);
    brutePack(c);
  },
  whistle: (c) => {
    whistle(c);
    fluff(c, 230);
    c.sums(36);
    fluff(c, 300);
    cross(c, 32);
    c.fork(
      [sign('good', 'gate', 'pearls'), () => { c.sums(34); fluff(c, 190, 5.4); c.sums(36); }],
      [sign('brave', 'gate', 'big'), () => { whistle(c); fluff(c, 340); c.put(gate(c.s, c.side() * 2.35, mul(2))); c.go(10); }],
    );
    c.put(brush(c.s + 4, c.side() * 2.6));
    c.go(10);
    c.sums(50);
    slalomTide(c);
  },
};

export function buildPool(rank: number, seed: number, stars?: readonly [number, number]): Level {
  const r = Math.max(0, Math.min(7, Math.floor(rank) || 0)), id = seed >>> 0;
  const k = knobs(r), rng = new Rng(Math.imul(id, 2654435761) ^ (r + 1)), c = new Track(k, rng);
  const theme = POOL.themes[(id - EXTRA_FROM) % POOL.themes.length]!;
  OPENINGS[openingOfPool(id)]!(c);
  BODIES[theme]!(c);
  const goals: [number, number] = stars ? [stars[0], stars[1]] : [k.start * 3, k.start * 8];
  return {
    id: courseId(r, id), world: 3, start: k.start, length: Math.ceil(c.s + RUNOUT), seed: id, stars: goals,
    items: c.items, tips: [{ s: 0, key: `course.${theme}` }], course: { rank: r, seed: id },
  };
}

export const openingOfPool = (seed: number): number => new Rng((seed >>> 0) ^ 0x5eed).int(OPENINGS.length);

POOL.build = buildPool;
