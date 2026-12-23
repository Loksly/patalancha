/** The balance checks, cut into pieces so vitest can run them side by side, one file per worker. */
import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/levels';
import { report, tacticReport } from '../../src/levels/balance';
import { TACTICS } from '../../src/sim/tactics';

export function levelSuite(from: number, to: number): void {
  describe(`balance of levels ${from} to ${to}`, () => {
    for (const level of LEVELS.filter((l) => l.id >= from && l.id <= to))
      it(`level ${level.id} holds its invariants`, () => expect(report(level).failures).toEqual([]), 60_000);
  });
}

/** Tactics are averaged over every level; each file takes its share of them. */
export function tacticSuite(part: number, parts: number): void {
  const mine = TACTICS.filter((_, i) => i % parts === part);
  it(`no tactic is a must-pick (${mine.join(', ')})`, () => expect(tacticReport(LEVELS, mine).failures).toEqual([]), 180_000);
}
