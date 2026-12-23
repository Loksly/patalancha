import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import { report } from '../src/levels/balance';

describe('balance', () => {
  for (const level of LEVELS) it(`level ${level.id} holds its invariants`, () => expect(report(level).failures).toEqual([]), 30_000);
});
