import { describe, expect, it } from 'vitest';
import { levelById } from '../src/levels';
import { hitBoss } from '../src/sim/boss/hit';
import { BOSS_RADIUS, createBot, Cause, createGame, DURATIONS, Ev, hashState, step, type Game, type Input } from '../src/sim';

const STILL: Input = { x: 0, formation: -1, avalanche: false };
const level = levelById(6)!;

/** Plays with the expert until `until` holds. */
function play(g: Game, until: (g: Game) => boolean, bot = createBot('expert')): void {
  for (let i = 0; i < 60 * 200 && !until(g) && g.phase === 'play'; i++) step(g, bot(g));
  expect(until(g)).toBe(true);
}

describe('the boss fight', () => {
  it('stops the flock short of the boss until it is beaten, then lets it through', () => {
    const g = createGame(level), boss = g.boss!;
    let furthest = 0;
    play(g, () => { if (boss.mood !== 'beaten') furthest = Math.max(furthest, g.flock.s); return boss.mood === 'beaten'; });
    expect(furthest).toBeCloseTo(boss.stop, 5);
    expect(boss.stop + BOSS_RADIUS[boss.id]).toBeLessThan(boss.s);
    play(g, () => g.phase === 'won');
    expect(g.pearls.filter((p) => p.s > boss.stop && p.taken).length).toBeGreaterThan(0);
  });

  it('announces every attack before it lands', () => {
    const g = createGame(level), boss = g.boss!, bot = createBot('expert');
    let told = 0, strikes = 0;
    for (let i = 0; i < 60 * 200 && g.phase === 'play'; i++) {
      step(g, bot(g));
      for (let k = 0; k < g.events.length; k++) {
        const e = g.events.list[k]!;
        if (e.type === Ev.BossTell) told = g.time;
        if (e.type === Ev.BossStrike) { strikes++; expect(g.time - told).toBeGreaterThanOrEqual(DURATIONS.tell - 1e-6); }
      }
    }
    expect(strikes).toBeGreaterThan(3);
    expect(boss.phase).toBe(2);
  });

  it('sweeps one half of the channel only', () => {
    const lostBySide = (dodge: boolean) => {
      const g = createGame(level), boss = g.boss!;
      play(g, () => boss.mood === 'tell' && boss.move === 'chain');
      const x = (dodge ? -boss.side : boss.side) * 3.6;
      // A big flock only gets right out of the way as a File: the others are too wide.
      while (boss.mood === 'tell') step(g, { ...STILL, x, formation: 2 });
      return g.events.list.slice(0, g.events.length).filter((e) => e.type === Ev.DuckLost && e.b === Cause.Boss).length;
    };
    expect(lostBySide(true)).toBe(0);
    expect(lostBySide(false)).toBeGreaterThan(10);
  });

  it('counts hits double on the weak point, while it shows', () => {
    const g = createGame(level), boss = g.boss!;
    play(g, () => boss.mood === 'open');
    const before = boss.hp;
    hitBoss(g, 10, 0, boss.x);
    expect(before - boss.hp).toBe(20);
    hitBoss(g, 10, 0, boss.x + 2);
    expect(before - boss.hp).toBe(30);
  });

  it('cannot be hurt while it rises', () => {
    const g = createGame(level), boss = g.boss!;
    play(g, () => boss.mood === 'entering');
    hitBoss(g, 100, 0, boss.x);
    expect(boss.hp).toBe(boss.max);
  });

  it('cannot drag on for ever in splash, whatever is left of the flock', () => {
    const g = createGame(level, { difficulty: 'splash' });
    for (let i = 0; i < 60 * 240 && g.phase === 'play'; i++) step(g, STILL);
    expect(g.phase).toBe('won');
  });

  it('replays the same', () => {
    const run = () => {
      const g = createGame(level), bot = createBot('expert');
      for (let i = 0; i < 60 * 55; i++) step(g, bot(g));
      return hashState(g);
    };
    expect(run()).toBe(run());
  });
});
