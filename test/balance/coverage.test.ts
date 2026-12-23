import { expect, it } from 'vitest';
import { LEVELS } from '../../src/levels';

it('every level is checked by one of these files', () => {
  // Only the names are wanted: the glob is never loaded.
  const ranges = Object.keys(import.meta.glob('./levels-*.test.ts')).map((name) => {
    const [, from, to] = /levels-(\d+)-(\d+)/.exec(name)!;
    return [Number(from), Number(to)] as const;
  });
  expect(LEVELS.filter((l) => !ranges.some(([a, b]) => l.id >= a && l.id <= b)).map((l) => l.id)).toEqual([]);
});
