import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import { report, routes } from '../src/levels/balance';
import { LEVEL_13, LEVEL_14, LEVEL_15, LEVEL_16, LEVEL_17 } from '../src/levels/world3';
import { EDGE } from '../src/sim/constants';
import { edgeAt } from '../src/sim/narrow';
import { damageBody, roleCount } from '../src/sim/flock';
import { gate, horde, role } from '../src/levels/helpers';
import { Track } from '../src/render/game/track';
import { Cause, createBot, createGame, Ev, step } from '../src/sim';
import { LEAP_SPAN } from '../src/sim/spans';
import type { HazardItem, LeapItem, Level } from '../src/sim/types';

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

describe('level 15', () => {
  it('stays out of the list until the pool opens', () => expect(LEVELS.some((l) => l.id === LEVEL_15.id)).toBe(false));

  it('holds the invariants of the other levels', () => expect(report(LEVEL_15).failures).toEqual([]), 120_000);

  it('slings whoever skims an eddy towards its spin, and nobody else', () => {
    /** Where the flock ends up, steering dead straight at `x` past one drain. */
    const drift = (x: number, spin?: HazardItem['spin']) => {
      const drain: HazardItem = { t: 'drain', s: 60, x: 0, r: 2.4, spin };
      const level: Level = { ...LEVEL_15, items: [drain], tips: [] };
      const g = createGame(level);
      while (g.flock.s < 62) step(g, { x, formation: 2, avalanche: false });
      return g.flock.x - x;
    };
    expect(drift(1.8, 1)).toBeGreaterThan(1);
    expect(drift(1.8, -1)).toBeLessThan(-1);
    expect(Math.abs(drift(1.8))).toBeLessThan(0.3);
    expect(Math.abs(drift(3.4, 1))).toBeLessThan(0.1);
  });
});

describe('levels 16 and 17', () => {
  const both = [LEVEL_16, LEVEL_17];
  it('stay out of the list until the pool opens', () => expect(LEVELS.some((l) => both.some((b) => b.id === l.id))).toBe(false));

  it('hold the invariants of the other levels', () => expect(both.flatMap((l) => report(l).failures)).toEqual([]), 240_000);

  it('closes the lane gently and opens it again', () => {
    const lane = [{ t: 'narrow' as const, s: 100, length: 40, half: 2.9 }];
    expect([90, 105, 120, 135, 150].map((s) => +edgeAt(lane, s).toFixed(2))).toEqual([EDGE, 3.63, 2.9, 3.63, EDGE]);
  });

  it('keeps every duck and all the Grime between the floats', () => {
    const g = createGame(LEVEL_16), bot = createBot('expert');
    while (g.phase === 'play' && g.ticks < 60 * 240) {
      step(g, bot(g));
      for (let i = 0; i < g.bodies.count; i++) expect(Math.abs(g.bodies.x[i]!)).toBeLessThanOrEqual(edgeAt(g.narrows, g.bodies.s[i]!) + 1e-4);
      for (let i = 0; i < g.enemies.high; i++) if (g.enemies.alive[i] && g.enemies.px[i] !== g.enemies.x[i]) expect(Math.abs(g.enemies.x[i]!)).toBeLessThanOrEqual(edgeAt(g.narrows, g.enemies.s[i]!) + 0.05);
    }
  });

  it('puts the lights out and brings them back before the finish', () => {
    const g = createGame(LEVEL_17), bot = createBot('expert'), lights: [number, number][] = [];
    while (g.phase === 'play' && g.ticks < 60 * 240) {
      step(g, bot(g));
      for (let i = 0; i < g.events.length; i++) if (g.events.list[i]!.type === Ev.Blackout) lights.push([g.events.list[i]!.a, Math.round(g.flock.s)]);
    }
    expect(lights).toEqual([[0, 150], [1, 344]]);
  });
});

describe('level 14, the whistle', () => {
  it('stays out of the list until the pool opens', () => expect(LEVELS.some((l) => l.id === LEVEL_14.id)).toBe(false));

  it('holds the invariants of the other levels', () => expect(report(LEVEL_14).failures).toEqual([]), 120_000);

  it('keeps the lifeguard out of harm while there are ducklings to take it', () => {
    const g = createGame({ ...LEVEL_14, items: [gate(10, 0, role('whistle'), { w: 9 })], tips: [] });
    while (g.flock.s < 12) step(g, { x: 0, formation: -1, avalanche: false });
    const guard = Array.from({ length: g.bodies.count }, (_, i) => i).find((i) => g.bodies.role[i] === 3)!, before = g.flock.n;
    damageBody(g, guard, 1, Cause.Contact);
    expect([roleCount(g, 3), g.flock.n]).toEqual([1, before - 1]);
  });

  it('blows when Grime comes within reach, and parts it down the middle', () => {
    const items = [gate(10, 0, role('whistle'), { w: 9 }), horde(40, 0, 6, 200, 'fluff')];
    const g = createGame({ ...LEVEL_14, items, tips: [] });
    let blasts = 0;
    while (!blasts && g.flock.s < 40) {
      step(g, { x: 0, formation: -1, avalanche: false });
      for (let i = 0; i < g.events.length; i++) if (g.events.list[i]!.type === Ev.Whistle) blasts++;
    }
    expect(blasts).toBe(1);
    let apart = 0;
    for (let i = 0; i < g.enemies.high; i++) if (g.enemies.alive[i] && g.enemies.kx[i]!) apart += Math.sign(g.enemies.kx[i]!) === Math.sign(g.enemies.x[i]! - g.flock.x) ? 1 : -1;
    expect(apart).toBeGreaterThan(0);
  });
});
