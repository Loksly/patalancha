import { describe, expect, it } from 'vitest';
import { LEVEL_24 } from '../src/levels/world4';
import { hitBoss } from '../src/sim/boss/hit';
import { CHARGE_GAPS, CHARGE_HALF, CLOG_CLING, FILL_SECONDS, JUNK_COST, JUNK_HALF, junkSeconds, WORN } from '../src/sim/boss/clog';
import { avalancheNeed, Cause, createBot, createGame, Ev, hashState, step, type Difficulty, type Game, type Input } from '../src/sim';
import { FILE } from '../src/sim/types';

const STILL: Input = { x: 0, formation: -1, avalanche: false };

/** Plays with the expert until `until` holds. */
function play(g: Game, until: (g: Game) => boolean, bot = createBot('expert')): void {
  for (let i = 0; i < 60 * 240 && !until(g) && g.phase === 'play'; i++) step(g, bot(g));
  expect(until(g)).toBe(true);
}

const events = (g: Game) => g.events.list.slice(0, g.events.length);

/** A fight with the first thing afloat. */
function thrown(difficulty: Difficulty = 'normal'): Game {
  const g = createGame(LEVEL_24, { difficulty });
  play(g, () => g.boss!.junk.length > 0);
  return g;
}

/** What one blow of 10 from `x` takes off the head. */
const blow = (g: Game, x: number, cause: Cause = Cause.Blast): number => {
  const before = g.boss!.hp;
  hitBoss(g, 10, cause, x);
  return before - g.boss!.hp;
};

describe('El Gran Atasco', () => {
  it('is hurt by its own things shot back at it, and takes back the ones that sink', () => {
    const g = thrown(), b = g.boss!, j = b.junk[0]!, before = b.hp;
    expect(b.worn).toBe(WORN - 1);
    hitBoss(g, j.hp, Cause.Shot, j.x);
    expect([b.junk.length, before - b.hp]).toEqual([0, Math.round(b.max * JUNK_COST)]);

    const h = thrown(), c = h.boss!;
    let back = false;
    for (let i = 0; i < 60 * junkSeconds(h) + 5 && !back; i++) {
      c.junk.forEach((q) => { q.hp = q.max; });
      step(h, { ...STILL, x: c.junk[0]!.x > 0 ? -4 : 4 });
      back = events(h).some((e) => e.type === Ev.JunkBack);
    }
    expect([back, c.worn]).toEqual([true, WORN]);
  });

  it('is armoured by what it wears, never in splash, and takes double with its mouth open', () => {
    for (const [difficulty, taken] of [['normal', 5.5], ['splash', 10]] as const) {
      const g = thrown(difficulty);
      g.boss!.junk.length = 0;
      expect(blow(g, 0)).toBeCloseTo(taken);
    }
    const g = thrown(), b = g.boss!;
    Object.assign(b, { junk: [], worn: 0, mood: 'open', move: 'flood', marks: [-1.6] });
    expect(blow(g, 1.6)).toBeCloseTo(20);
    // Head on, its own stream stops the droplets.
    expect(blow(g, -1.6, Cause.Shot)).toBe(0);
    expect(blow(g, 1.6, Cause.Shot)).toBeGreaterThan(0);
  });

  it('always leaves a way out of a charge that can be reached in time from anywhere', () => {
    for (const gap of CHARGE_GAPS) for (const from of [-4, 4]) {
      const g = createGame(LEVEL_24), b = g.boss!;
      play(g, () => b.phase === 2 && b.mood === 'idle');
      // From the far side, with a sock and a can in the water.
      Object.assign(b, { junk: [
        { kind: 'sock', x: -2.2, s: g.flock.s + 5, hp: 1e9, max: 1e9, age: 0, wait: 0 },
        { kind: 'can', x: 1, s: g.flock.s + 13, hp: 1e9, max: 1e9, age: 0, wait: 1 },
      ] });
      for (let i = 0; i < 90; i++) { b.mood = 'idle'; b.time = 0; step(g, { ...STILL, x: from }); }
      Object.assign(b, { mood: 'tell', move: 'charge', time: 0, marks: [gap] });
      g.flock.invuln = 0;
      let lost = 0;
      while (b.mood === 'tell' || b.mood === 'strike') {
        step(g, { ...STILL, x: gap, formation: FILE });
        lost += events(g).filter((e) => e.type === Ev.DuckLost && e.b === Cause.Boss).length;
      }
      expect([gap, from, lost]).toEqual([gap, from, 0]);
      expect(Math.abs(g.flock.x - gap)).toBeLessThan(CHARGE_HALF);
    }
    expect(Math.min(...Object.values(JUNK_HALF))).toBeGreaterThan(1);
  });

  it('only holds on at the end, while the Avalanche fills by itself and says so once', () => {
    const g = createGame(LEVEL_24), b = g.boss!;
    play(g, () => b.mood === 'cling');
    expect(b.hp).toBeLessThanOrEqual(b.max * CLOG_CLING + 1);
    g.charge = 0;
    let ticks = 0, told = 0;
    while (g.charge < avalancheNeed(g)) {
      step(g, STILL);
      ticks++;
      told += events(g).filter((e) => e.type === Ev.Patalancha).length;
    }
    // Three seconds by itself, less for whoever keeps on shooting.
    expect(ticks / 60).toBeLessThanOrEqual(FILL_SECONDS + 0.05);
    // When a shot is what tops it up, it says so on the next tick.
    step(g, STILL);
    told += events(g).filter((e) => e.type === Ev.Patalancha).length;
    expect([told, b.junk.length]).toEqual([1, 0]);
    for (let i = 0; i < 120; i++) step(g, { ...STILL, avalanche: i === 0 });
    expect(b.mood === 'dying' || b.mood === 'beaten').toBe(true);
  });

  it('never drops below what it needs for the end before it holds on', () => {
    const g = thrown(), b = g.boss!;
    hitBoss(g, b.max * 3, Cause.Avalanche, 0);
    expect(b.hp).toBeGreaterThan(0);
  });

  it('cannot be lost in splash, and ends even if nobody touches the screen', () => {
    const g = createGame(LEVEL_24, { difficulty: 'splash' }), bot = createBot('idle');
    while (g.phase === 'play' && g.ticks < 60 * 240) step(g, bot(g));
    expect([g.phase, g.boss!.mood]).toEqual(['won', 'beaten']);
  });

  it('is beaten by the expert in a storm', () => {
    const g = createGame(LEVEL_24, { difficulty: 'storm' }), bot = createBot('expert');
    while (g.phase === 'play' && g.ticks < 60 * 240) step(g, bot(g));
    expect([g.phase, g.dropped]).toEqual(['won', 0]);
  });

  it('replays the same', () => {
    const run = () => {
      const g = createGame(LEVEL_24), bot = createBot('expert');
      for (let i = 0; i < 60 * 90; i++) step(g, bot(g));
      return hashState(g);
    };
    expect(run()).toBe(run());
  });
});
