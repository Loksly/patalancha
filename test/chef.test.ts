import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import { report } from '../src/levels/balance';
import { KITCHEN_BOSS } from '../src/levels/kitchenBoss';
import { BARE_SECONDS, covered, FORK_HALF, oiled } from '../src/sim/boss/grease';
import { hitBoss } from '../src/sim/boss/hit';
import { Cause, createBot, createGame, DURATIONS, Ev, hashState, step, type Difficulty, type Game, type Input } from '../src/sim';

const STILL: Input = { x: 0, formation: -1, avalanche: false };

/** Plays with the expert until `until` holds. */
function play(g: Game, until: (g: Game) => boolean, bot = createBot('expert')): void {
  for (let i = 0; i < 60 * 200 && !until(g) && g.phase === 'play'; i++) step(g, bot(g));
  expect(until(g)).toBe(true);
}

/** A fight that has just begun, with the lid on the right. */
function facing(difficulty: Difficulty = 'normal'): Game {
  const g = createGame(KITCHEN_BOSS, { difficulty });
  play(g, () => g.boss!.mood === 'idle');
  g.boss!.lid = 1;
  return g;
}

/** What one blow of 10 from `x` takes off him. */
const blow = (g: Game, x: number): number => {
  const before = g.boss!.hp;
  hitBoss(g, 10, Cause.Blast, x);
  return before - g.boss!.hp;
};

describe('Chef Grasa', () => {
  it('stays out of the list of levels for now', () => expect(LEVELS.some((l) => l.id === 12)).toBe(false));

  it('holds the invariants of the other levels', () => expect(report(KITCHEN_BOSS).failures).toEqual([]), 120_000);

  it('lets nothing through the lid, and everything on the other side', () => {
    const g = facing();
    expect([blow(g, 1.5), blow(g, -1.5)]).toEqual([0, 10]);
  });

  it('lets half through in splash', () => {
    const g = facing('splash');
    expect(blow(g, 1.5)).toBe(5);
  });

  it('has the lid knocked out of his hand if it takes enough blows, and picks it up again', () => {
    const g = facing(), b = g.boss!;
    let blows = 0;
    while (b.bare <= 0 && blows < 1000) { blow(g, 1.5); blows++; }
    expect(blows).toBeGreaterThan(100);
    expect(g.events.list.slice(0, g.events.length).some((e) => e.type === Ev.BossGong)).toBe(true);
    // Uncovered, but not soft: no hit counts double.
    expect([blow(g, 1.5), blow(g, -1.5)]).toEqual([10, 10]);
    for (let t = 0; t < BARE_SECONDS * 60 + 2; t++) step(g, STILL);
    expect([b.dent, covered(b, 1.5)]).toEqual([0, true]);
  });

  it('brings the fork down on the bare side only, and only its column suffers', () => {
    const g = createGame(KITCHEN_BOSS), b = g.boss!, bot = createBot('expert');
    let strikes = 0;
    for (let i = 0; i < 60 * 200 && g.phase === 'play' && strikes < 4; i++) {
      const forking = b.move === 'fork' && b.mood === 'tell';
      // Sit where it was drawn, to see who it takes.
      step(g, forking ? { ...STILL, x: b.marks[0]! } : bot(g));
      const events = g.events.list.slice(0, g.events.length);
      if (!events.some((e) => e.type === Ev.BossStrike && e.b === 2)) continue;
      strikes++;
      const x = b.marks[0]!;
      expect(x * -b.lid).toBeGreaterThanOrEqual(FORK_HALF);
      const lost = events.filter((e) => e.type === Ev.DuckLost && e.b === Cause.Boss);
      expect(lost.length).toBeGreaterThan(0);
      for (const e of lost) expect(Math.abs(e.x - x)).toBeLessThan(FORK_HALF + 0.01);
    }
    expect(strikes).toBe(4);
  });

  it('counts everything double while the fork is stuck, lid or no lid', () => {
    const g = createGame(KITCHEN_BOSS), b = g.boss!;
    play(g, () => b.mood === 'open');
    expect([blow(g, 2), blow(g, -2)]).toEqual([20, 20]);
  });

  it('spills oil that takes no duck, and only makes the flock late', () => {
    const g = createGame(KITCHEN_BOSS), b = g.boss!;
    play(g, () => b.puddles.length === 2);
    const p = b.puddles[0]!, at = g.flock.x;
    expect(oiled(g, b)).toBe(true);
    const lost = g.flock.lost;
    b.skid = 0;
    step(g, { ...STILL, x: at + 3 });
    expect(g.flock.x - at).toBeLessThan(0.05);
    expect(g.flock.lost).toBe(lost);
    // The other puddle is to one side only: the other way stays dry.
    expect(Math.abs(b.puddles[1]!.x - p.x)).toBeCloseTo(2.6);
    for (let t = 0; t < 5 * 60 + 2; t++) step(g, STILL);
    expect(b.puddles).toEqual([]);
  });

  it('splits at half health, and the halves take turns after bubbling a warning', () => {
    const g = createGame(KITCHEN_BOSS), b = g.boss!, bot = createBot('expert');
    play(g, () => b.mood === 'idle');
    b.hp = b.max / 2;
    let turns = 0, bubbled = -1;
    for (let i = 0; i < 60 * 40 && g.phase === 'play' && turns < 3; i++) {
      step(g, bot(g));
      for (let k = 0; k < g.events.length; k++) {
        const e = g.events.list[k]!;
        if (e.type === Ev.BossBubble) bubbled = g.time;
        if (e.type !== Ev.BossTurn) continue;
        turns++;
        expect(b.move === 'fork' && (b.mood === 'tell' || b.mood === 'strike' || b.mood === 'open')).toBe(false);
        expect(g.time - bubbled).toBeGreaterThanOrEqual(DURATIONS.tell - 0.02);
      }
    }
    expect([b.phase, turns]).toEqual([2, 3]);
  });

  it('replays the same', () => {
    const run = () => {
      const g = createGame(KITCHEN_BOSS), bot = createBot('expert');
      for (let i = 0; i < 60 * 80; i++) step(g, bot(g));
      return hashState(g);
    };
    expect(run()).toBe(run());
  });
});
