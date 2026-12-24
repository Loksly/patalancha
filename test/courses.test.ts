import { describe, expect, it } from 'vitest';
import { ghostKey, levelPrint } from '../src/ghost/recording';
import { LEVELS } from '../src/levels';
import { judge } from '../src/levels/courses/accept';
import { APPROVED } from '../src/levels/courses/approved';
import { openingOf } from '../src/levels/courses/build';
import { buildCourse, courseFor, courseOf, isApproved, RANK_COUNT, themeOf } from '../src/levels/courses';
import { createGame } from '../src/sim';
import { LEAP_SPAN } from '../src/sim/spans';
import type { Level } from '../src/sim/types';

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
