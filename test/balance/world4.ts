/** La Alcantarilla is not in the list of levels yet: its balance is checked from its own, with the crowd counted too. */
import { describe, expect, it } from 'vitest';
import { createGame, step } from '../../src/sim';
import { createBot } from '../../src/sim/bots';
import { report, routes } from '../../src/levels/balance';
import { WORLD4 } from '../../src/levels/world4';

/** Most Grime that may be drawn at once. */
const ON_SCREEN = 700;

export function sewerSuite(from: number, to: number): void {
  describe(`balance of levels ${from} to ${to}`, () => {
    for (const level of WORLD4.filter((l) => l.id >= from && l.id <= to)) {
      it(`level ${level.id} holds its invariants`, () => expect(report(level).failures).toEqual([]), 240_000);
      it(`level ${level.id} never drops Grime nor crowds the screen`, () => {
        for (const route of routes(level)) {
          const g = createGame(level), bot = createBot('expert', 1, route);
          let most = 0;
          while (g.phase === 'play' && g.ticks < 60 * 240) {
            step(g, bot(g));
            if (g.ticks % 6) continue;
            let shown = 0;
            for (let i = 0; i < g.enemies.high; i++) {
              const ahead = g.enemies.s[i]! - g.flock.s;
              if (g.enemies.alive[i] && ahead > -12 && ahead < 80) shown++;
            }
            most = Math.max(most, shown);
          }
          expect(most).toBeLessThanOrEqual(ON_SCREEN);
          expect(g.dropped).toBe(0);
        }
      }, 120_000);
    }
  });
}
