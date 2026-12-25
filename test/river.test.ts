import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import { themeOf } from '../src/levels/courses';
import { arrived, choose, countOf, cross, crowdOf, newRun, offer, SPLASH_END, startStretch, stretchOf } from '../src/levels/river';
import { beatenBosses, endRiver, FEATHERS_PER_STRETCH, keepRiver, noteStretch, riverOpen } from '../src/progress/river';
import { emptyRun } from '../src/progress/tracker';
import { createBot, step, type BotKind } from '../src/sim';
import { DIFFICULTY } from '../src/sim/state';
import { spawnGrime } from '../src/sim/grime';
import { K_FLUFF, KIND_HP } from '../src/sim/pools';
import { Rng } from '../src/sim/rng';
import { newProfile } from '../src/store/data';
import { cleanRiver, DOOR_MAX, DOORS, type Door, type RiverRun } from '../src/store/river';
import { Store, type StorageLike } from '../src/store';

const bosses = LEVELS.filter((l) => l.boss);
const memory = (seed: Record<string, string> = {}): StorageLike => {
  const map = new Map(Object.entries(seed));
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
};

/**
 * A river swum by a bot that takes doors at random, up to `most` stretches: the stretch where it fell (or
 * the first not tried), the most Grime ever within sight and alive, and how many found no room.
 */
function swim(kind: BotKind, seed: number, most: number) {
  let run = newRun(seed * 7919, 'normal', 0), sight = 0, alive = 0, dropped = 0;
  const picks = new Rng(seed);
  while (run.stretch < most) {
    const g = startStretch(run, bosses), bot = createBot(kind, seed * 100 + run.stretch), e = g.enemies;
    while (g.phase === 'play' && g.ticks < 60 * 300) {
      step(g, bot(g));
      if (g.ticks % 30) continue;
      let near = 0;
      for (let j = 0; j < e.high; j++) if (e.alive[j] && e.s[j]! - g.flock.s < 45) near++;
      sight = Math.max(sight, near);
      alive = Math.max(alive, e.count);
    }
    dropped += g.dropped;
    if (g.phase !== 'won') break;
    run = cross(run, g);
    if (run.choosing) { const doors = offer(run); run = choose(run, doors[picks.int(doors.length)]!); }
  }
  return { fell: run.stretch + 1, sight, alive, dropped };
}

describe('the stretches of the river', () => {
  it('climbs two courses a rank, fights every fifth, and never repeats a theme straight away', () => {
    for (const seed of [1, 77, 4_000_000_000]) {
      const list = Array.from({ length: 30 }, (_, i) => stretchOf(seed, i + 1, bosses));
      expect(list.filter((s) => s.boss).map((s) => s.n)).toEqual([5, 10, 15, 20, 25, 30]);
      const courses = list.filter((s) => !s.boss);
      courses.forEach((s, k) => expect(s.level.course!.rank).toBe(Math.min(7, Math.floor(k / 2))));
      courses.slice(1).forEach((s, i) => expect(themeOf(s.level.course!.seed)).not.toBe(themeOf(courses[i]!.level.course!.seed)));
      expect(list[4]!.level.id).not.toBe(list[9]!.level.id);
      // A boss takes no place among the courses, so the stretch after it is as hard as it was.
      courses.slice(1).forEach((s, i) => expect(s.life).toBeGreaterThanOrEqual(courses[i]!.life));
      // The first fight takes less of it than the course before.
      expect(list[4]!.life).toBeLessThan(list[3]!.life);
      list.slice(1).forEach((s, i) => {
        expect(s.volunteers).toBeLessThanOrEqual(list[i]!.volunteers);
      });
      expect([list[0]!.life, list[0]!.big, list[0]!.more, list[0]!.volunteers]).toEqual([1, 1, 1, 30]);
      expect(list[29]!.volunteers).toBe(20);
      expect(list[2]!.life).toBeGreaterThan(1);
      expect(stretchOf(seed, 23, bosses)).toEqual(list[22]);
    }
  });

  it('has no fights for whoever has beaten nobody', () => {
    expect(Array.from({ length: 12 }, (_, i) => stretchOf(3, i + 1, [])).some((s) => s.boss)).toBe(false);
  });
});

describe('the doors of a lock', () => {
  const at = (stretch: number, picks: Door[] = [], tactics = 0) => ({ seed: 9, stretch, picks, tactics });

  it('are two different ones, the same ones after a reload', () => {
    for (let n = 1; n < 40; n++) {
      const doors = offer(at(n));
      expect(new Set(doors).size).toBe(2);
      expect(offer(at(n))).toEqual(doors);
    }
  });

  it('never offer what cannot go higher, and run out in the end', () => {
    const full = DOORS.flatMap((d) => Array<Door>(DOOR_MAX[d]).fill(d));
    expect(offer(at(30, full))).toEqual([]);
    for (let n = 1; n < 20; n++) expect(offer(at(n, full.filter((d) => d !== 'range')))).toEqual(['range']);
  });

  it('give what they say to the next stretch', () => {
    const plain = startStretch(newRun(5, 'normal', 0), bosses);
    const run: RiverRun = { ...newRun(5, 'normal', 0), picks: ['rate', 'range', 'damage', 'pierce', 'fireman', 'umbrella', 'whistle'], charge: 10_000 };
    const g = startStretch(run, bosses);
    expect([g.flock.rate, g.flock.range, g.flock.damage, g.flock.pierce]).toEqual([1.2, 1.2, 1, 1]);
    expect([g.flock.firemen.length, g.flock.shields.length, g.flock.n - plain.flock.n]).toEqual([1, 1, 3]);
    expect(g.charge).toBeGreaterThan(0);
    expect(g.charge).toBeLessThan(10_000);
  });
});

describe('a run', () => {
  const won = (run: RiverRun, ducks: number) => {
    const g = startStretch(run, bosses);
    g.flock.n = ducks;
    g.pearlCount = 7;
    return g;
  };

  it('banks the ducks of each stretch and takes only a door on offer', () => {
    let run = newRun(11, 'normal', 0);
    run = cross(run, won(run, 80));
    expect([run.stretch, run.safe, run.pearls, run.choosing]).toEqual([1, 80, 7, true]);
    const not = DOORS.find((d) => !offer(run).includes(d))!;
    expect(choose(run, not)).toBe(run);
    const chosen = choose(run, offer(run)[1]!);
    expect([chosen.picks.length, chosen.choosing]).toEqual([1, false]);
    expect(choose(chosen, offer(run)[0]!)).toBe(chosen);
  });

  it('pays perlas and fifteen feathers a stretch, never for the ducks', () => {
    const p = newProfile('a');
    let run = newRun(11, 'normal', 0);
    run = cross(run, won(run, 80));
    keepRiver(p, run);
    expect([p.river.best.safe, p.river.run]).toEqual([80, run]);
    const lost = won(run, 0);
    const end = endRiver(p, run, lost);
    expect(end).toEqual({ safe: 80, stretches: 1, pearls: 14, feathers: FEATHERS_PER_STRETCH, record: true });
    expect([p.river.run, p.river.best, p.pearls, p.feathers]).toEqual([null, { safe: 80, stretches: 1 }, 14, 15]);
    expect(endRiver(p, newRun(1, 'normal', 0, p.river.best.safe)).record).toBe(false);
    expect(p.river.best.safe).toBe(80);
  });

  it('counts what happens in the water, and no win', () => {
    const p = newProfile('a');
    const medals = noteStretch(p, { ...emptyRun(), kills: 1500, ducks: 160, chain: 3, left: 2, formations: 7 }, LEVELS);
    expect([p.stats.kills, p.stats.ducks, p.stats.wins, p.stats.close, p.stats.shifter]).toEqual([1500, 160, 0, -1, 0]);
    expect(medals.map((m) => m.id).sort()).toEqual(['broom', 'domino', 'patosaur']);
  });

  it('opens once the plug is out', () => {
    const p = newProfile('a');
    expect(riverOpen(p, LEVELS)).toBe(false);
    p.stars['6'] = 1;
    expect([riverOpen(p, LEVELS), beatenBosses(p, LEVELS).map((l) => l.id)]).toEqual([true, [6]]);
  });

  it('ends by itself only in Splash', () => {
    expect(arrived({ ...newRun(1, 'splash', 0), stretch: SPLASH_END })).toBe(true);
    expect(arrived({ ...newRun(1, 'normal', 0), stretch: SPLASH_END })).toBe(false);
  });
});

describe('the river in a save', () => {
  const run: RiverRun = { ...newRun(42, 'normal', 0), stretch: 3, safe: 250, picks: ['rate', 'damage', 'rate'], charge: 12, pearls: 30 };

  it('comes back as it was written', () => {
    const store = memory(), first = new Store(store);
    keepRiver(first.profile, run);
    first.save();
    expect(new Store(store).profile.river).toEqual({ best: { safe: 250, stretches: 3 }, run });
  });

  it('is empty in a save from before there was a river, which keeps everything else', () => {
    const old = { v: 3, active: 'a', profiles: [{ id: 'a', unlocked: 7, pearls: 55 }] };
    const store = new Store(memory({ patalancha: JSON.stringify(old) }));
    expect([store.recovered, store.profile.pearls, store.profile.river]).toEqual([false, 55, { best: { safe: 0, stretches: 0 }, run: null }]);
  });

  it('forgets a run that could not have happened, and only that', () => {
    const best = { safe: 9, stretches: 1 };
    for (const bad of [
      7, 'x', [], { ...run, seed: -1 }, { ...run, stretch: 1.5 }, { ...run, safe: '9' }, { ...run, picks: ['gold'] },
      { ...run, picks: Array(6).fill('rate'), stretch: 9 }, { ...run, picks: ['rate', 'rate', 'rate', 'rate'] },
      { ...run, difficulty: 'hard' }, { ...run, mark: -1 }, { ...run, mark: undefined }, { ...run, tactics: 1e9 }, { ...run, choosing: 1 }, { ...run, charge: null },
    ]) expect(cleanRiver({ best, run: bad }), JSON.stringify(bad)).toEqual({ best, run: null });
    for (const bad of [null, 3, { best: { safe: -1, stretches: 0 } }, { best: 'all' }]) expect(cleanRiver(bad)).toEqual({ best: { safe: 0, stretches: 0 }, run: null });
  });
});

describe('the toughness of the Grime', () => {
  it('shares out a fraction of a life point among the horde, the same every time', () => {
    const g = startStretch(newRun(5, 'normal', 0), bosses);
    g.mods.grimeLife = 1.3;
    g.lifeOwed = 0;
    const lives = Array.from({ length: 100 }, () => g.enemies.max[spawnGrime(g, K_FLUFF, 0, 500, 0, -1)]!);
    expect(new Set(lives)).toEqual(new Set([Math.floor(KIND_HP[K_FLUFF]! * 1.3), Math.ceil(KIND_HP[K_FLUFF]! * 1.3)]));
    expect(Math.abs(lives.reduce((a, b) => a + b, 0) - 130 * KIND_HP[K_FLUFF]!)).toBeLessThanOrEqual(1);
  });

  it('never asks a phone for more than it can draw', () => {
    for (const difficulty of ['normal', 'storm'] as const) {
      for (let n = 1; n <= 40; n++) {
        const stretch = stretchOf(9, n, bosses), grime = DIFFICULTY[difficulty].grime * countOf(stretch, difficulty);
        expect(crowdOf(stretch.level, 45) * grime).toBeLessThanOrEqual((difficulty === 'storm' ? 900 : 700) + 0.001);
        expect(crowdOf(stretch.level, 75) * grime).toBeLessThanOrEqual(1200.001);
      }
    }
  });
});

describe('the bots on the river', () => {
  // The whole table is `node scripts/river.mjs`; this only watches that nothing drifts far.
  it('lets the clumsy one go early and the expert far, with no Grime left out', () => {
    const clumsy = [1, 2, 3].map((seed) => swim('clumsy', seed, 8)), expert = swim('expert', 2, 11);
    const middle = clumsy.map((r) => r.fell).sort((a, b) => a - b)[1]!;
    expect(middle).toBeGreaterThanOrEqual(3);
    expect(middle).toBeLessThanOrEqual(6);
    expect(expert.fell).toBe(12);
    for (const r of [...clumsy, expert]) {
      expect(r.dropped).toBe(0);
      expect(r.sight).toBeLessThanOrEqual(700);
      expect(r.alive).toBeLessThanOrEqual(1200);
    }
  }, 120_000);
});
