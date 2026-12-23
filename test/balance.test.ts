import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import { report, tacticReport } from '../src/levels/balance';

describe('balance', () => {
  for (const level of LEVELS) it(`level ${level.id} holds its invariants`, () => expect(report(level).failures).toEqual([]), 30_000);
  it('no tactic is a must-pick', () => expect(tacticReport(LEVELS).failures).toEqual([]), 90_000);
});
