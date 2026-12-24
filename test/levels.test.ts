import { describe, expect, it } from 'vitest';
import { levelPrint } from '../src/ghost/recording';
import { LEVELS } from '../src/levels';

/** Ghosts and challenge links out in the world carry these: a published level does not change. */
const PUBLISHED: Record<number, string> = { 1: '6146d9ba', 2: '07c0e1c4', 3: '9fc3035e', 4: 'c5a7a56f', 5: '16820466', 6: 'c6507d6b' };

describe('published levels', () => {
  it('still print as they did', () => {
    for (const [id, print] of Object.entries(PUBLISHED)) expect([id, levelPrint(LEVELS.find((l) => l.id === Number(id))!)]).toEqual([id, print]);
  });
});
