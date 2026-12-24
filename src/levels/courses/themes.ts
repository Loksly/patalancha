/** One clear idea per course: introduce it, push it, and end with it at full blast. */
import { add, arm, box, drain, gate, jacuzzi, mul, sign, up } from '../helpers';
import type { Track } from './kit';

export const THEMES = ['tide', 'bombs', 'brutes', 'narrow', 'armory', 'spa', 'falls'] as const;
export type Theme = (typeof THEMES)[number];

/** A gate on one side only: there for whoever steers to it, and never for a flock left in the middle. */
const toll = (c: Track, op = mul(2), x = c.side() * 2.35): void => { c.put(gate(c.s, x, op)); c.go(8); };
const prize = (c: Track): void => {
  const x = c.side() * 2.5;
  c.put(box(c.s + 4, x, 30, { t: 'ducks', n: 20 }), box(c.s + 4, -x, 30, { t: 'pearls', n: 25 }));
  c.go(10);
};
/** The last horde, fifteen ducks' worth of width, and room to see it die. */
const tide = (c: Track): void => {
  c.clear();
  c.swarm(c.k.finale, 0, 8.4, {}, false);
};

export const BODIES: Record<Theme, (c: Track) => void> = {
  // Sums and doors: the more you choose well, the more you mow down.
  tide: (c) => {
    c.door(230);
    c.fork(
      [sign('good', 'gate', 'pearls'), () => { c.sums(30); c.pearls(); c.swarm(180, c.side() * 1.8, 4.6); c.sums(36); }],
      [sign('brave', 'big', 'gate'), () => { c.door(330); toll(c); c.sums(30); }],
    );
    c.leap();
    c.sums(45);
    c.door(230);
    c.sums(50);
    c.clear();
    c.door(c.k.finale, 0, 8.4, false);
  },
  // Chain reactions: a few, then a field, then the whole shelf.
  bombs: (c) => {
    c.bombs(2);
    c.swarm(200);
    c.leap();
    c.sums(34);
    c.bombs(3);
    c.swarm(230);
    c.fork(
      [sign('good', 'gate'), () => { c.sums(34); c.bombs(2); c.swarm(170, c.side() * 1.6, 5); c.sums(30); }],
      [sign('brave', 'big', 'gate'), () => { c.bombs(4 + c.k.clutter); c.swarm(330); c.put(drain(c.s - 4, c.side() * 2.6)); toll(c); }],
    );
    toll(c, arm('balloons'));
    c.clear();
    c.bombs(6 + c.k.clutter, 10, 3);
    tide(c);
  },
  // Heavyweights: one, then two, then the biggest of them leading the crowd.
  brutes: (c) => {
    toll(c, arm(c.rng.next() < 0.5 ? 'hose' : 'torpedo'));
    c.big(1);
    c.swarm(150);
    c.leap();
    c.sums(34);
    c.fork(
      [sign('good', 'gate'), () => { c.sums(34); c.swarm(180); c.sums(30); }],
      [sign('brave', 'big'), () => { c.big(0.5, -2); c.big(0.5, 2); c.swarm(160); toll(c); c.sums(30); }],
    );
    c.weapons('hose', 'torpedo');
    c.clear();
    c.big(2);
    c.go(-12);
    tide(c);
  },
  // Tight spots: brushes and plugholes to thread, in File.
  narrow: (c) => {
    // Gentle ranks leave all the time in the world between one brush and the next, and have small ones.
    const slalom = (n: number): void => {
      let x = c.side() * 2.8;
      for (let i = 0; i < n; i++, x = -x) {
        c.put({ t: 'brush', s: c.s + 4, x, r: 0.7 + 0.45 * c.k.t });
        c.put({ t: 'pearls', s: c.s + 2, x: -x * 0.6, n: 5, path: 'line' });
        c.go(c.k.rank > 3 ? 9 : 12);
      }
    };
    c.sums(28);
    slalom(c.k.rank < 4 ? 1 : 2);
    c.swarm(220);
    c.fork(
      [sign('good', 'gate', 'pearls'), () => { c.sums(30); c.pearls('wave', 10, 0); c.swarm(170, c.side() * 1.8, 4.6); c.sums(30); }],
      [sign('brave', 'brush', 'big'), () => { slalom(c.k.rank < 4 ? 2 : 3); c.swarm(280); toll(c); c.sums(30); }],
    );
    c.leap();
    c.sums(45);
    slalom(1);
    if (c.k.rank > 2) c.put(drain(c.s + 2, c.side() * 2.8));
    c.door(230);
    c.clear();
    tide(c);
  },
  // Choose your toy: each choice is followed by the crowd that puts it to work.
  armory: (c) => {
    c.weapons('balloons', 'soap');
    c.swarm(240);
    c.weapons('hose', 'bubbles');
    c.big(1);
    c.swarm(200);
    c.leap();
    c.weapons('torpedo', 'dryer');
    c.big(1.1, c.side() * 1.5);
    c.sums(50);
    c.weapons('soap', 'balloons');
    c.clear();
    c.bombs(1 + c.k.clutter);
    tide(c);
  },
  // Bath night: warm water on one side, and always something to tempt you out of it.
  spa: (c) => {
    const pool = (against: () => void): void => {
      const x = c.side() * 2.35, at = c.s + 6;
      c.put(jacuzzi(at, x));
      c.s = at;
      against();
      c.s = Math.max(c.s, at + 16);
    };
    c.swarm(210);
    pool(() => c.put(gate(c.s + 5, -poolSide(c), add(c.near(22)), { w: 4.5 })));
    c.swarm(200);
    c.leap();
    c.sums(44);
    pool(() => c.swarm(150, -poolSide(c), 4.4));
    c.swarm(180);
    pool(() => c.put(gate(c.s + 6, -poolSide(c), mul(2), { w: 4.5 })));
    toll(c, up('rate'));
    c.clear();
    tide(c);
  },
  // Over the edge, again and again.
  falls: (c) => {
    c.swarm(180);
    c.leap();
    c.sums(34);
    toll(c, arm('balloons'));
    c.swarm(200);
    c.big(0.8);
    c.sums(40);
    c.leap({ pearls: 16, dy: -12 });
    c.sums(48);
    c.bombs(1 + c.k.clutter, 4);
    c.swarm(150);
    prize(c);
    c.clear();
    tide(c);
  },
};

/** The half of the channel the latest pool is in. */
function poolSide(c: Track): number {
  for (let i = c.items.length - 1; i >= 0; i--) {
    const item = c.items[i]!;
    if (item.t === 'jacuzzi') return item.x;
  }
  return 0;
}
