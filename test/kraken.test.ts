import { describe, expect, it } from 'vitest';
import { LEVEL_18 } from '../src/levels/world3';
import { hitBoss } from '../src/sim/boss/hit';
import { BRAID_COST, BRAID_HALF, BRAID_SECONDS, headShare, mess, MESS_STEPS, SPLASH_SECONDS } from '../src/sim/boss/hair';
import { Cause, createBot, createGame, Ev, hashState, step, type Difficulty, type Game, type Input } from '../src/sim';

const STILL: Input = { x: 0, formation: -1, avalanche: false };

/** Plays with the expert until `until` holds. */
function play(g: Game, until: (g: Game) => boolean, bot = createBot('expert')): void {
  for (let i = 0; i < 60 * 200 && !until(g) && g.phase === 'play'; i++) step(g, bot(g));
  expect(until(g)).toBe(true);
}

/** A fight up to the moment the first plait is down. */
function stuck(difficulty: Difficulty = 'normal'): Game {
  const g = createGame(LEVEL_18, { difficulty });
  play(g, () => g.boss!.braids.length > 0);
  return g;
}

/** What one blow of 10 from `x` takes off the head. */
const blow = (g: Game, x: number): number => {
  const before = g.boss!.hp;
  hitBoss(g, 10, Cause.Blast, x);
  return before - g.boss!.hp;
};

const events = (g: Game) => g.events.list.slice(0, g.events.length);

describe('Pelukraken', () => {
  it('brings a plait down on the lane the flock is in, and only that lane suffers', () => {
    const g = createGame(LEVEL_18), b = g.boss!, bot = createBot('expert');
    play(g, () => b.mood === 'tell', bot);
    const x = b.marks[0]!;
    expect(Math.abs(x - g.flock.x)).toBeLessThan(1);
    let lost = 0;
    while (b.mood === 'tell' || !b.braids.length) {
      step(g, { ...STILL, x });
      for (const e of events(g)) if (e.type === Ev.DuckLost && e.b === Cause.Boss) { lost++; expect(Math.abs(e.x - x)).toBeLessThan(BRAID_HALF + 0.01); }
    }
    expect(lost).toBeGreaterThan(0);
  });

  it('takes the blows on a stuck plait, and loses a good part of his health when it comes undone', () => {
    const g = stuck(), b = g.boss!, p = b.braids[0]!, before = b.hp;
    expect(blow(g, p.x)).toBe(0);
    hitBoss(g, p.hp, Cause.Blast, p.x);
    expect([b.braids.length, before - b.hp]).toEqual([0, Math.round(b.max * BRAID_COST)]);
  });

  it('cushions half of what reaches the head, except in splash', () => {
    for (const [difficulty, taken] of [['normal', 5], ['splash', 10]] as const) {
      const g = stuck(difficulty), x = g.boss!.braids[0]!.x;
      expect(blow(g, x > 0 ? x - BRAID_HALF - 0.1 : x + BRAID_HALF + 0.1)).toBe(taken);
    }
  });

  it('cushions less and less as he gets dishevelled, in three steps, and says so', () => {
    const g = stuck(), b = g.boss!, x = b.braids[0]!.x;
    const beside = x > 0 ? x - BRAID_HALF - 0.1 : x + BRAID_HALF + 0.1, got: number[] = [], told: number[] = [];
    for (let i = 0; i < 60 * 120 && mess(b) < MESS_STEPS; i++) {
      if (mess(b) === got.length) got.push(headShare(b));
      step(g, STILL);
      for (const e of events(g)) if (e.type === Ev.Mess) told.push(e.a);
    }
    got.push(headShare(b));
    expect(got.map((v) => +v.toFixed(3))).toEqual([0.5, 0.667, 0.833, 1]);
    expect(told).toEqual([1, 2, 3]);
    expect(blow(g, beside)).toBe(10);
  });

  it('takes the plait back whole if it is left alone, later in splash', () => {
    for (const [difficulty, seconds] of [['normal', BRAID_SECONDS], ['splash', SPLASH_SECONDS]] as const) {
      const g = stuck(difficulty), b = g.boss!;
      let ticks = 0, cut = 0;
      // Out of its way, and shooting nothing of it.
      const away = b.braids[0]!.x > 0 ? -4 : 4;
      while (b.braids.length) {
        b.braids[0]!.hp = b.braids[0]!.max;
        step(g, { ...STILL, x: away });
        ticks++;
        cut += events(g).filter((e) => e.type === Ev.Braid).length;
      }
      expect(events(g).some((e) => e.type === Ev.BraidBack)).toBe(true);
      expect(ticks / 60).toBeGreaterThan(seconds - 0.2);
      expect(ticks / 60).toBeLessThan(seconds + 0.5);
      expect(cut).toBe(0);
    }
  });

  it('tangles whoever the yarn catches, until it changes formation', () => {
    const g = createGame(LEVEL_18), b = g.boss!;
    play(g, () => b.move === 'tangle' && b.mood === 'tell');
    while (b.mood === 'tell') step(g, { ...STILL, x: b.marks[0]! });
    expect(b.tangled).toBeGreaterThan(1.9);
    const at = g.flock.x;
    step(g, { ...STILL, x: at + 3 });
    const slow = g.flock.x - at;
    step(g, { ...STILL, x: at + 3, formation: g.flock.formation === 1 ? 0 : 1 });
    expect(b.tangled).toBe(0);
    expect(events(g).some((e) => e.type === Ev.Shake)).toBe(true);
    const from = g.flock.x;
    step(g, { ...STILL, x: from + 3 });
    expect(slow).toBeLessThan((g.flock.x - from) * 0.5);
  });

  it('from half health brings two: one after the other, or both with a way through between', () => {
    const g = stuck(), b = g.boss!, bot = createBot('expert'), seen = new Set<string>();
    b.hp = b.max / 2;
    for (let i = 0; i < 60 * 120 && g.phase === 'play' && seen.size < 2; i++) {
      step(g, bot(g));
      if (b.mood !== 'open' || b.braids.length < 2) continue;
      const [p, q] = b.braids as [typeof b.braids[0], typeof b.braids[0]];
      if (b.move === 'both') expect(Math.abs(p.x - q.x) - BRAID_HALF * 2).toBeCloseTo(2.8);
      else expect(p.age).toBeGreaterThan(q.age + 1);
      seen.add(b.move);
    }
    expect([b.phase, [...seen].sort()]).toEqual([2, ['both', 'seq']]);
  });

  it('is beaten far sooner by whoever undoes the plaits than by whoever shoots the head', () => {
    const fight = (headOnly: boolean) => {
      const g = createGame(LEVEL_18), bot = createBot('expert'), b = g.boss!;
      let from = 0, cut = 0;
      while (g.phase === 'play' && b.mood !== 'beaten' && g.ticks < 60 * 300) {
        const input = bot(g);
        // Stays out of the plait's lane and keeps on at the head.
        if (headOnly && b.mood === 'open' && b.braids.length) { input.x = b.braids.length > 1 ? 0 : b.braids[0]!.x > 0 ? -2.3 : 2.3; input.formation = 2; }
        step(g, input);
        for (const e of events(g)) { if (e.type === Ev.BossEnter) from = g.ticks; if (e.type === Ev.Braid) cut++; }
      }
      expect(b.mood).toBe('beaten');
      return { seconds: (g.ticks - from) / 60, cut };
    };
    const undoing = fight(false), shooting = fight(true);
    expect(undoing.cut).toBeGreaterThan(3);
    expect(undoing.seconds).toBeLessThan(shooting.seconds * 0.7);
    expect(undoing.seconds).toBeLessThan(70);
  });

  it('cannot be lost in splash, and ends even if nobody touches the screen', () => {
    const g = createGame(LEVEL_18, { difficulty: 'splash' }), bot = createBot('idle');
    while (g.phase === 'play' && g.ticks < 60 * 240) step(g, bot(g));
    expect([g.phase, g.boss!.mood]).toEqual(['won', 'beaten']);
  });

  it('replays the same', () => {
    const run = () => {
      const g = createGame(LEVEL_18), bot = createBot('expert');
      for (let i = 0; i < 60 * 90; i++) step(g, bot(g));
      return hashState(g);
    };
    expect(run()).toBe(run());
  });
});
