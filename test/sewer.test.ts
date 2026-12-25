/** La Alcantarilla's mechanics: the fork of three and Las Tuberías. */
import { describe, expect, it } from 'vitest';
import { createGame, step, type Level } from '../src/sim';
import { createBot } from '../src/sim/bots';
import { ISLETS3 } from '../src/sim/leap';
import { routes } from '../src/levels/balance';
import { L, add, fork3, gate, horde, pipes, sign } from '../src/levels/helpers';
import { Track, BRANCH3 } from '../src/render/game/track';

const way = (s: number, ducks: number) => [gate(s, L, add(ducks))];
const level: Level = {
  id: 19, world: 4, start: 40, length: 260, seed: 3, stars: [1, 2],
  items: [
    fork3(40, 56, [sign('good', 'gate'), way(70, 1)], [sign('secret', 'mystery'), way(70, 2)], [sign('brave', 'gunk'), way(70, 3)]),
    pipes(130),
    horde(200, 0, 6, 40),
  ],
};

const swim = (x: number): number[] => {
  const g = createGame(level);
  while (g.phase === 'play' && g.flock.s < 60) step(g, { x, formation: -1, avalanche: false });
  return g.choices;
};

describe('a fork of three', () => {
  it('is decided by the mouth the middle of the flock swims into', () => {
    expect([swim(-2.6), swim(0), swim(2.6)]).toEqual([[0], [1], [2]]);
  });

  it('leaves the side mouths within reach of the widest flock', () => {
    // However wide the flock, its middle may always go 1.6 to either side.
    expect(ISLETS3).toBeLessThan(1.6);
  });

  it('noses a flock heading at an islet off it', () => {
    expect([swim(-ISLETS3 + 0.01), swim(ISLETS3 - 0.01)]).toEqual([[1], [1]]);
    expect([swim(-ISLETS3 - 0.01), swim(ISLETS3 + 0.01)]).toEqual([[0], [2]]);
  });

  it('is balanced and played by the bots as three routes', () => {
    expect(routes(level)).toEqual([0, 1, 2]);
    for (const route of routes(level)) {
      const g = createGame(level), bot = createBot('expert', 1, route);
      while (g.phase === 'play' && g.flock.s < 60) step(g, bot(g));
      expect(g.choices).toEqual([route]);
    }
  });

  it('bends the lane only for the outer two', () => {
    const track = new Track(level);
    expect([0, 1, 2].map((path) => track.offset(70, [path]).x)).toEqual([-BRANCH3, 0, BRANCH3]);
  });
});

describe('Las Tuberías', () => {
  const track = new Track(level);

  it('loops in the air and puts the lane back down where the leap says', () => {
    const height = Array.from({ length: 19 }, (_, i) => track.offset(130 + i, [1]).y);
    expect(Math.max(...height)).toBeGreaterThan(4);
    expect(track.offset(148, [1]).y).toBeCloseTo(-4);
    expect(track.offset(148, [1]).x).toBeCloseTo(0);
  });

  it('tells the camera how far the loop has carried the lane', () => {
    expect(track.heave(120, [1])).toBe(0);
    expect(track.heave(139, [1])).toBeGreaterThan(3);
  });
});
