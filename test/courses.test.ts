import { describe, expect, it } from 'vitest';
import { ghostKey, levelPrint } from '../src/ghost/recording';
import { LEVELS } from '../src/levels';
import { judge } from '../src/levels/courses/accept';
import { APPROVED } from '../src/levels/courses/approved';
import { openingOf } from '../src/levels/courses/build';
import { buildCourse, built, courseFor, courseOf, EXTRA_FROM, EXTRA_RANK, isApproved, RANK_COUNT, themeOf, type Theme } from '../src/levels/courses';
import { APPROVED_POOL } from '../src/levels/pool/approved';
import { openingOfPool } from '../src/levels/pool/build';
import { playLevel, routes } from '../src/levels/balance';
import { levelOf } from '../src/ghost/challenge';
import { newProfile, validate } from '../src/store/data';
import { createGame } from '../src/sim';
import { BOMB_RADIUS } from '../src/sim/constants';
import { LEAP_SPAN } from '../src/sim/spans';
import type { BlockItem, BruteItem, GateItem, HazardItem, HordeItem, Item, JacuzziItem, Level } from '../src/sim/types';

const ranks = Array.from({ length: RANK_COUNT }, (_, r) => r);

/** The same rules the hand-made levels keep around leaps and forks. */
function clear(l: Level): string[] {
  const bad: string[] = [];
  const all = l.items.flatMap((i) => (i.t === 'fork' ? i.paths.flat() : [i]));
  for (const leap of all) if (leap.t === 'leap') {
    for (const i of all) if (i !== leap && i.t !== 'fork' && i.s > leap.s && i.s < leap.s + LEAP_SPAN[leap.kind] + 3) bad.push(`${i.t} at ${i.s} in the leap at ${leap.s}`);
  }
  for (const f of l.items) if (f.t === 'fork') {
    for (const i of l.items) if (i !== f && i.s >= f.s && i.s <= f.s + f.length) bad.push(`${i.t} at ${i.s} inside the fork`);
    for (const i of f.paths.flat()) if (i.s < f.s + 14 || i.s > f.s + f.length) bad.push(`path item at ${i.s}`);
  }
  return bad;
}

describe('approved courses', () => {
  it('still build exactly what was approved: an old link keeps its course', () => {
    for (const rank of ranks) for (const [seed, two, three, print] of APPROVED[rank]!) {
      const l = courseOf(rank, seed);
      expect([rank, seed, levelPrint(l)]).toEqual([rank, seed, print]);
      expect(l.stars).toEqual([two, three]);
      expect(l.course).toEqual({ rank, seed });
      expect(l.boss).toBeUndefined();
      expect([rank, seed, clear(l)]).toEqual([rank, seed, []]);
    }
  });

  it('never gives the same theme twice running, nor the same start', () => {
    for (const rank of ranks) {
      const list = APPROVED[rank]!;
      expect(list.length).toBeGreaterThanOrEqual(21);
      expect(new Set(list.map((e) => e[0])).size).toBe(list.length);
      list.forEach((e, i) => {
        const next = list[(i + 1) % list.length]![0];
        expect(themeOf(e[0])).not.toBe(themeOf(next));
        // Across a change of rank too: the position decides the theme.
        expect(themeOf(e[0])).toBe(themeOf(APPROVED[0]![i]![0]));
        if (i + 1 < list.length) expect([rank, i, openingOf(e[0])]).not.toEqual([rank, i, openingOf(next)]);
      });
    }
  });

  it('has ids of its own and goes round when the list ends', () => {
    const ids = new Set(ranks.flatMap((r) => APPROVED[r]!.map((e) => courseOf(r, e[0]).id)));
    expect(ids.size).toBe(APPROVED.flat().length);
    for (const l of LEVELS) expect(ids.has(l.id)).toBe(false);
    expect(courseFor(2, APPROVED[2]!.length)).toEqual(courseFor(2, 0));
  });

  it('are still good for the bots (one of each rank)', () => {
    for (const rank of ranks) {
      const [seed, two, three] = APPROVED[rank]![rank % 7]!;
      const v = judge(courseOf(rank, seed), rank);
      expect([rank, v.why, v.stars]).toEqual([rank, '', [two, three]]);
    }
  }, 120_000);
});

describe('courses of La Piscina', () => {
  const offered = [5, 6, 7];

  it('still build exactly what was approved', () => {
    for (const rank of ranks) expect(APPROVED_POOL[rank]!.length > 0).toBe(offered.includes(rank));
    for (const rank of offered) for (const [seed, two, three, print] of APPROVED_POOL[rank]!) {
      const l = courseOf(rank, seed);
      expect([rank, seed, levelPrint(l)]).toEqual([rank, seed, print]);
      expect([l.world, l.stars, l.course]).toEqual([3, [two, three], { rank, seed }]);
      expect([rank, seed, clear(l)]).toEqual([rank, seed, []]);
      expect(seed).toBeGreaterThanOrEqual(EXTRA_FROM);
      expect(isApproved(rank, seed)).toBe(true);
    }
  });

  it('never gives the same theme twice running, nor the same start', () => {
    for (const rank of offered) {
      const list = APPROVED_POOL[rank]!;
      expect(new Set(list.map((e) => e[0])).size).toBe(list.length);
      list.forEach((e, i) => {
        const next = list[(i + 1) % list.length]![0];
        expect(themeOf(e[0])).not.toBe(themeOf(next));
        expect(themeOf(e[0])).toBe(themeOf(APPROVED_POOL[offered[0]!]![i]![0]));
        if (i + 1 < list.length) expect([rank, i, openingOfPool(e[0])]).not.toEqual([rank, i, openingOfPool(next)]);
      });
    }
  });

  it('are good for the bots, and never more than a phone can draw (one of each theme)', () => {
    for (const rank of offered) for (const [seed, two, three] of APPROVED_POOL[rank]!.slice(0, 4)) {
      const l = courseOf(rank, seed), v = judge(l, rank);
      expect([rank, seed, v.why, v.stars]).toEqual([rank, seed, '', [two, three]]);
      for (const route of routes(l)) for (const kind of ['expert', 'clumsy'] as const) {
        const r = playLevel(l, kind, 1, undefined, route);
        expect([seed, kind, r.tide <= 700, r.dropped]).toEqual([seed, kind, true, 0]);
      }
    }
  }, 300_000);

  it('takes turns with the classic ones from its rank on, without taking away the course on offer', () => {
    const classic = (rank: number, n: number) => APPROVED[rank]![n % APPROVED[rank]!.length]![0];
    for (let rank = 0; rank < RANK_COUNT; rank++) for (const wins of [0, 7, 30]) {
      // What a save from before had on offer: the classic one of its wins, whatever they are.
      expect(courseFor(rank, wins, wins + 1).seed).toBe(classic(rank, wins));
      expect(courseFor(rank, wins + 1, wins + 1).seed).toBe(rank < EXTRA_RANK ? classic(rank, wins + 1) : APPROVED_POOL[rank]![0]![0]);
      expect(courseFor(rank, wins + 2, wins + 1).seed).toBe(classic(rank, wins + 2));
    }
    const run = Array.from({ length: 60 }, (_, n) => courseFor(EXTRA_RANK, n).seed);
    expect(run.filter((s) => s >= EXTRA_FROM).length).toBe(30);
    run.slice(1).forEach((s, i) => expect(themeOf(s)).not.toBe(themeOf(run[i]!)));
  });

  it('remembers where the turns start: after the wins of an older save, at once for a new one', () => {
    const p = newProfile('a');
    expect(p.mixFrom).toBe(0);
    const { mixFrom: _, ...old } = { ...p, stats: { ...p.stats, wins: 40 } };
    const read = validate({ v: 3, active: 'a', profiles: [old] })!.profiles[0]!;
    expect(read.mixFrom).toBe(41);
    expect(validate({ v: 3, active: 'a', profiles: [{ ...read, stats: { ...read.stats, wins: 50 } }] })!.profiles[0]!.mixFrom).toBe(41);
  });

  it('a link to a course this version does not have is told apart, not broken', () => {
    expect(levelOf({ kind: 'course', rank: 5, seed: EXTRA_FROM + 999_999 }, LEVELS)).toBeUndefined();
    const [seed] = APPROVED_POOL[5]![0]!;
    expect(built(levelOf({ kind: 'course', rank: 5, seed }, LEVELS)!)).toBe(true);
  });
});

describe('any seed', () => {
  it('builds a playable level, approved or not', () => {
    for (const rank of [-1, 0, 7, 99, Number.NaN]) for (const seed of [0, 1, 2 ** 32 - 1, 123456789, -5, 2.5, Number.NaN]) {
      const l = buildCourse(rank, seed);
      expect(l.length).toBeGreaterThan(200);
      expect(l.length).toBeLessThan(600);
      expect(l.stars[0]).toBeLessThan(l.stars[1]);
      expect(createGame(l).flock.n).toBeGreaterThan(0);
      expect(clear(l)).toEqual([]);
      expect(levelPrint(buildCourse(rank, seed))).toBe(levelPrint(l));
    }
    expect(isApproved(0, 123456789)).toBe(false);
    expect(isApproved(0, APPROVED[0]![0]![0])).toBe(true);
    expect(isApproved(99, APPROVED[7]![0]![0])).toBe(false);
  });

  it('keeps one ghost for each course, and the same one every time', () => {
    const keys = APPROVED.flatMap((list, rank) => list.map(([seed]) => ghostKey(courseOf(rank, seed), false)));
    expect(new Set(keys).size).toBe(keys.length);
    expect(ghostKey(courseFor(3, 5), false)).toBe(keys[3 * 21 + 5]);
    for (const key of keys) expect(key).toMatch(/^c:[0-9a-f]{8}$/);
  });
});

describe('endings', () => {
  /** What lies on the track after the last waterfall, paths of the forks left out. */
  const tail = (l: Level) => {
    const lip = Math.max(...l.items.map((i) => (i.t === 'leap' ? i.s : 0)));
    return l.items.filter((i) => i.s > lip && i.t !== 'fork');
  };
  const each = (theme: Theme, check: (l: Level, end: Item[], name: string) => void) => {
    for (const rank of ranks) for (const [seed] of APPROVED[rank]!) {
      if (themeOf(seed) === theme) check(courseOf(rank, seed), tail(courseOf(rank, seed)), `rank ${rank}, seed ${seed}`);
    }
  };
  const last = <T extends Item>(items: Item[], t: T['t']) => items.filter((i) => i.t === t) as T[];

  it('tide: nothing but a horde behind a door', () => {
    each('tide', (_, end, name) => {
      const final = end.reduce((a, b) => (b.s > a.s ? b : a));
      expect(final.t === 'horde' && !!final.door, name).toBe(true);
    });
  });

  it('bombs: a chain of them inside the last horde', () => {
    each('bombs', (_, end, name) => {
      const final = last<HordeItem>(end, 'horde').at(-1)!;
      const inside = last<BlockItem>(end, 'bomb').filter((b) => b.s > final.s);
      expect(inside.length, name).toBeGreaterThanOrEqual(5);
      // Each one within reach of the blast of the one before.
      inside.slice(1).forEach((b, i) => expect(Math.hypot(b.x - inside[i]!.x, b.s - inside[i]!.s), name).toBeLessThan(BOMB_RADIUS + 0.8));
    });
  });

  it('brutes: three abreast, the biggest in the middle', () => {
    each('brutes', (_, end, name) => {
      const [left, mid, right] = last<BruteItem>(end, 'brute').slice(-3);
      expect([left!.x < -2, mid!.x, right!.x > 2], name).toEqual([true, 0, true]);
      expect(mid!.hp, name).toBeGreaterThan(Math.max(left!.hp, right!.hp) * 1.4);
    });
  });

  it('narrow: the horde in pieces from side to side, brushes between', () => {
    each('narrow', (_, end, name) => {
      const pieces = last<HordeItem>(end, 'horde').slice(-4);
      pieces.slice(1).forEach((h, i) => expect(Math.sign(h.x), name).toBe(-Math.sign(pieces[i]!.x)));
      expect(last<HazardItem>(end, 'brush').filter((b) => b.s > pieces[0]!.s).length, name).toBe(3);
    });
  });

  it('armory: two choices of toy in a row, then a brute and bombs in the tide', () => {
    each('armory', (_, end, name) => {
      const toys = last<GateItem>(end, 'gate').filter((g) => g.op.k === 'weapon').slice(-4);
      expect(toys.length, name).toBe(4);
      expect(toys[2]!.s - toys[0]!.s, name).toBeLessThan(20);
      expect(last<BruteItem>(end, 'brute').length, name).toBeGreaterThanOrEqual(1);
      expect(last<BlockItem>(end, 'bomb').length, name).toBeGreaterThanOrEqual(3);
    });
  });

  it('spa: a long pool on one side and the tide on the other', () => {
    each('spa', (_, end, name) => {
      const pool = last<JacuzziItem>(end, 'jacuzzi').at(-1)!;
      expect(pool.length, name).toBeGreaterThanOrEqual(30);
      expect(last<HordeItem>(end, 'horde').some((h) => Math.sign(h.x) === -Math.sign(pool.x)), name).toBe(true);
    });
  });

  it('falls: the last leap lands at the feet of the last horde', () => {
    each('falls', (l, end, name) => {
      const lip = Math.max(...l.items.map((i) => (i.t === 'leap' ? i.s : 0)));
      expect(end.every((i) => i.t === 'horde' || i.t === 'pearls'), name).toBe(true);
      expect(last<HordeItem>(end, 'horde')[0]!.s - (lip + LEAP_SPAN.waterfall), name).toBeLessThan(14);
    });
  });
});
