import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import { report, routes } from '../src/levels/balance';
import { LEVEL_13 } from '../src/levels/world3';
import { Track } from '../src/render/game/track';
import { createBot, createGame, Ev, step } from '../src/sim';
import { LEAP_SPAN } from '../src/sim/spans';
import type { LeapItem } from '../src/sim/types';

const tube = LEVEL_13.items.find((i): i is LeapItem => i.t === 'leap')!;

describe('level 13', () => {
  it('stays out of the list until the pool opens', () => expect(LEVELS.some((l) => l.id === LEVEL_13.id)).toBe(false));

  it('has an expert who aims where a sliding gate is going to be', () => {
    for (const route of routes(LEVEL_13)) {
      const g = createGame(LEVEL_13), bot = createBot('expert', 1, route), taken: string[] = [];
      while (g.phase === 'play' && g.ticks < 60 * 240) {
        step(g, bot(g));
        for (let i = 0; i < g.events.length; i++) {
          const e = g.events.list[i]!, gate = e.type === Ev.Gate ? g.gates[e.id]! : undefined;
          if (gate?.item.move) taken.push(`${gate.item.op.k} ${gate.value}`);
        }
      }
      // One alone, the blue one of the crossing pair, on the brave side the doubler, and the one in the horde.
      expect(taken).toEqual(route ? ['add 40', 'add 30', 'mul 2', 'add 60'] : ['add 40', 'add 30', 'add 60']);
    }
  });

  it('holds the invariants of the other levels', () => expect(report(LEVEL_13).failures).toEqual([]), 120_000);
});

describe('El Tubo', () => {
  const span = LEAP_SPAN.tube;
  it('bends the lane both ways, comes out straight and bends less with less motion', () => {
    for (const calm of [false, true]) {
      const track = new Track(LEVEL_13, calm);
      expect(track.sway(tube.s, [])).toBeCloseTo(0);
      expect(track.sway(tube.s + span, [])).toBeCloseTo(0);
      expect(track.offset(tube.s + span + 1, []).x).toBeCloseTo(0);
      expect(track.offset(tube.s + span + 1, []).y).toBeCloseTo(tube.dy!);
    }
    const widest = (calm: boolean) => Math.max(...Array.from({ length: span }, (_, i) => Math.abs(new Track(LEVEL_13, calm).sway(tube.s + i, []))));
    expect(widest(false)).toBeGreaterThan(2);
    expect(widest(true)).toBeLessThan(widest(false) / 2);
  });
});
