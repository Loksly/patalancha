/** The last fight's own measures, besides what every level has to keep. */
import { describe, expect, it } from 'vitest';
import { createGame, step } from '../../src/sim';
import { createBot, type BotKind } from '../../src/sim/bots';
import { JUNK_HALF } from '../../src/sim/boss/clog';
import { LEVEL_24 } from '../../src/levels/world4';
import { sewerSuite } from './world4';

sewerSuite(24, 24);

/** A fight from the moment it rises. `headOnly` keeps clear of what floats and shoots at its mouth. */
function fight(kind: BotKind, { seed = 1, route = 0, headOnly = false, wave = true } = {}) {
  const g = createGame(LEVEL_24), bot = createBot(kind, seed, route), b = g.boss!;
  let from = 0;
  while (g.phase === 'play' && b.mood !== 'beaten' && g.ticks < 60 * 300) {
    const input = bot(g);
    if (headOnly && b.junk.length && b.move !== 'charge') {
      input.x = [0, -1.8, 1.8, -2.6, 2.6, -3.6, 3.6].find((x) => b.junk.every((j) => Math.abs(x - j.x) >= JUNK_HALF[j.kind] + 0.2)) ?? 0;
      input.formation = 2;
    }
    if (!wave && b.mood === 'cling') input.avalanche = false;
    step(g, input);
    if (!from && b.mood !== 'waiting') from = g.ticks;
  }
  return { won: b.mood === 'beaten', seconds: (g.ticks - from) / 60 };
}

describe('the measures of the last fight', () => {
  it('takes the expert a minute or so, and whoever only shoots far longer', () => {
    for (const route of [0, 1, 2]) {
      const { won, seconds } = fight('expert', { route });
      expect([route, won, seconds > 55 && seconds < 75]).toEqual([route, true, true]);
    }
    const shooting = fight('expert', { headOnly: true });
    expect(shooting.won).toBe(true);
    expect(shooting.seconds).toBeGreaterThan(fight('expert').seconds * 1.25);
    expect(shooting.seconds).toBeLessThan(100);
  }, 120_000);

  it('can be finished without the Avalanche', () => {
    expect(fight('expert', { wave: false }).won).toBe(true);
  });

  // A third of the fights, measured on 96 seeds by each way (31 % by each). What fits
  // here is 48 by each, where chance alone moves the sum by about five fights either way.
  it('lets somebody playing at random win one time in three, and never drag on', () => {
    const [blue, orange] = [0, 2].map((route) => Array.from({ length: 48 }, (_, i) => fight('clumsy', { seed: i + 1, route })).filter((r) => r.won));
    const all = [...blue!, ...orange!];
    expect(all.length).toBeGreaterThanOrEqual(21);
    expect(all.length).toBeLessThanOrEqual(43);
    expect(blue!.length).toBeGreaterThanOrEqual(orange!.length - 10);
    expect(Math.max(...all.map((r) => r.seconds))).toBeLessThanOrEqual(150);
  }, 180_000);
});
