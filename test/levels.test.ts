import { describe, expect, it } from 'vitest';
import { levelPrint } from '../src/ghost/recording';
import { LEVELS } from '../src/levels';

/** Ghosts and challenge links out in the world carry these: a published level does not change. */
const PUBLISHED: Record<number, string> = {
  1: '6146d9ba', 2: '07c0e1c4', 3: '9fc3035e', 4: 'c5a7a56f', 5: '16820466', 6: 'c6507d6b', 7: 'd0ab26ff', 8: 'f2e391c7', 9: 'cb065dd5', 10: 'b27209ae', 11: 'a9f70d39', 12: '2318b799',
  13: '23247ca8', 14: 'ede16a90', 15: '2081be7d', 16: '221ba7b9', 17: 'be3fc4f0', 18: 'a4b4c969',
  19: '6d4d112f', 20: 'cc84ea80', 21: '06b71aa0', 22: '29d0ec01', 23: 'ae7e515b', 24: 'e2681fac',
};

describe('published levels', () => {
  it('still print as they did', () => {
    for (const [id, print] of Object.entries(PUBLISHED)) expect([id, levelPrint(LEVELS.find((l) => l.id === Number(id))!)]).toEqual([id, print]);
  });
});
