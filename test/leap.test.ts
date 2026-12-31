import { describe, expect, it } from 'vitest';
import { createGame, Ev, hashState, LANDING_RADIUS, LEAP_SPAN, step, wayAt, type Game, type Input, type Item, type Level } from '../src/sim';
import { brush, fork, fork3, gatePair, horde, add, sign, waterfall } from '../src/levels/helpers';
import { LEVELS } from '../src/levels';

const level = (items: Item[], start = 30, length = 300): Level => ({ id: 99, world: 1, start, length, seed: 9, stars: [1, 2], items });
const steer = (x: number): Input => ({ x, formation: -1, avalanche: false });
const until = (g: Game, s: number, x = 0, seen?: Set<Ev>) => {
  while (g.phase === 'play' && g.flock.s < s) {
    step(g, steer(x));
    for (let i = 0; i < g.events.length; i++) seen?.add(g.events.list[i]!.type);
  }
};

const forked = () => level([
  fork(40, 60,
    [sign('good', 'gate'), [...gatePair(70, add(5), add(5)), waterfall(100)]],
    [sign('brave', 'big'), [horde(70, 0, 7, 120), brush(90, 0), waterfall(100, { dy: -9 })]]),
  horde(140, 0, 7, 80),
]);

describe('leaps', () => {
  it('flies over the gap without losing anybody', () => {
    // Grime right past the lip: the flock sails over it.
    const g = createGame(level([waterfall(40), horde(41, 0, 7, 200)]));
    until(g, 40.1);
    expect(g.air).not.toBeNull();
    const before = g.flock.n;
    const seen = new Set<Ev>();
    until(g, 40 + LEAP_SPAN.waterfall - 0.5, 0, seen);
    expect(g.air).not.toBeNull();
    expect(g.flock.n).toBe(before);
    expect(seen.has(Ev.DuckLost)).toBe(false);
    until(g, 40 + LEAP_SPAN.waterfall + 0.2, 0, seen);
    expect(seen.has(Ev.Land)).toBe(true);
    expect(g.air).toBeNull();
  });
  it('steers in the air and picks up the floating pearls', () => {
    const g = createGame(level([waterfall(40, { pearls: 12 })]));
    until(g, 41);
    const x = g.flock.x;
    step(g, steer(3));
    expect(g.flock.x).toBeGreaterThan(x);
    while (g.air) step(g, steer(g.pearls.find((p) => !p.taken && p.s > g.flock.s - 0.3)?.x ?? 0));
    expect(g.pearlCount).toBeGreaterThan(4);
  });
  it('bursts the gunk around the landing', () => {
    const land = 40 + LEAP_SPAN.waterfall;
    const g = createGame(level([waterfall(40), horde(land + 2.5, 0, 6, 80)], 30));
    until(g, land - 0.2);
    const near = () => {
      let n = 0;
      for (let i = 0; i < g.enemies.high; i++) if (g.enemies.alive[i] && Math.hypot(g.enemies.x[i]! - g.flock.x, g.enemies.s[i]! - g.flock.s) < LANDING_RADIUS - 0.5) n++;
      return n;
    };
    expect(near()).toBeGreaterThan(5);
    const kills = g.kills;
    until(g, land + 0.05);
    expect(near()).toBe(0);
    expect(g.kills).toBeGreaterThan(kills + 5);
  });
});

describe('forks', () => {
  it('takes the path on the side of the flock centre, and only that one exists', () => {
    for (const [x, path] of [[-3, 0], [3, 1]] as const) {
      const g = createGame(forked());
      expect(g.gates.length + g.hazards.length + g.leaps.length).toBe(0);
      const seen = new Set<Ev>();
      until(g, 41, x, seen);
      expect(seen.has(Ev.Fork)).toBe(true);
      expect(g.choices).toEqual([path]);
      expect(g.gates.length).toBe(path === 0 ? 2 : 0);
      expect(g.hazards.length).toBe(path);
      expect(g.leaps.map((l) => l.item.dy)).toEqual([path === 0 ? -7 : -9]);
      until(g, 160, x);
      expect(g.landed).toBe(1);
    }
  });
  it('lets the islet push a flock that heads straight at it, hurting nobody', () => {
    for (const x of [0, 0.2, -0.2]) {
      const g = createGame(forked());
      until(g, 39.9, x);
      expect(Math.abs(g.flock.x)).toBeGreaterThan(x === 0 ? 1 : 0.8);
      expect(Math.sign(g.flock.x)).toBe(x < 0 ? -1 : 1);
      expect(g.flock.n).toBe(30);
    }
  });
  it('replays bit for bit', () => {
    const play = () => {
      const g = createGame(forked());
      while (g.phase === 'play' && g.ticks < 1800) step(g, steer(Math.sin(g.ticks / 70) * 3));
      return hashState(g);
    };
    expect(play()).toBe(play());
  });
});

describe('level layout', () => {
  it('keeps the gaps and the forked stretches clear', () => {
    for (const l of LEVELS) {
      const all = l.items.flatMap((i) => (i.t === 'fork' ? i.paths.flat() : [i]));
      for (const leap of all) if (leap.t === 'leap') {
        for (const i of all) expect(i === leap || i.t === 'fork' || i.s <= leap.s || i.s >= leap.s + LEAP_SPAN[leap.kind] + 3 || (i.t === 'leap' && i.s === leap.s), `level ${l.id}: ${i.t} at ${i.s} inside the leap at ${leap.s}`).toBe(true);
      }
      for (const f of l.items) if (f.t === 'fork') {
        for (const i of l.items) expect(i === f || i.s < f.s || i.s > f.s + f.length, `level ${l.id}: ${i.t} at ${i.s} inside the fork`).toBe(true);
        for (const i of f.paths.flat()) expect(i.s >= f.s + 14 && i.s <= f.s + f.length, `level ${l.id}: path item at ${i.s}`).toBe(true);
      }
    }
  });
});

describe('what is lit up on the way to a fork', () => {
  const three = () => level([fork3(40, 56, [sign('good', 'gate'), []], [sign('brave', 'big'), []], [sign('good', 'gate'), []])]);
  for (const [name, make] of [['two', forked], ['three', three]] as const) it(`is the way taken, with ${name} ways`, () => {
    const taken = new Set<number>();
    for (const x of [-3, -1.6, -1, -0.2, 0.2, 1, 1.6, 3]) {
      const g = createGame(make()), fork = g.forks[0]!;
      until(g, 39.95, x);
      const shown = wayAt(fork, g.flock.x);
      until(g, 41, x);
      expect(g.choices).toEqual([shown]);
      taken.add(shown);
    }
    expect(taken.size).toBe(name === 'two' ? 2 : 3);
  });
});
