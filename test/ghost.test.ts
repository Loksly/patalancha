import { describe, expect, it } from 'vitest';
import { beats, cleanRecording, decode, ghostKey, keepBest, levelPrint, MAX_SAMPLES, Recorder, routeOf, sampleAt, type Recording } from '../src/ghost/recording';
import { chosenRival, rivals } from '../src/ghost/rival';
import { LEVELS } from '../src/levels';
import { createBot, createGame, finalScore, step } from '../src/sim';
import { newProfile, Store, validate, type StorageLike } from '../src/store';

const memory = (): StorageLike => {
  const map = new Map<string, string>();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
};

/** A whole level swum by the bot, recorded and simulated side by side with one that is not watched. */
function swim(id: number) {
  const level = LEVELS.find((l) => l.id === id)!;
  const game = createGame(level), recorder = new Recorder(), bot = createBot('expert');
  const seen: { s: number; x: number; n: number }[] = [];
  while (game.phase === 'play' && game.ticks < 60 * 200) {
    step(game, bot(game));
    recorder.watch(game);
    seen.push({ s: game.flock.s, x: game.flock.x, n: game.flock.n });
  }
  return { level, game, seen, run: recorder.finish(level, 'normal', game, finalScore(game)) };
}

const fake = (n: number, s = 0, h = '00000000'): Recording => ({ h, d: 'normal', n, s, c: '', k: btoa('d\0\x01') });

describe('recording', () => {
  const { level, game, seen, run } = swim(2);

  it('keeps what was seen, in less than a kilobyte', () => {
    expect(game.phase).toBe('won');
    expect(JSON.stringify(run).length).toBeLessThan(1024);
    expect(run).toMatchObject({ h: levelPrint(level), n: game.flock.n, d: 'normal' });
    expect(routeOf(run)).toEqual(game.choices);
    const samples = decode(run.k);
    expect(samples.length).toBeGreaterThan(level.length / 2 - 2);
    for (const at of [10, 60, 150, 300]) {
      const real = seen.find((v) => v.s >= at)!, ghost = sampleAt(samples, at);
      expect(Math.abs(ghost.x - real.x)).toBeLessThan(0.3);
      expect(ghost.n).toBe(real.n);
    }
    // Past the end it stays where it finished.
    expect(sampleAt(samples, 1e6).n).toBe(samples.at(-1)!.n);
    expect(sampleAt(samples, -5)).toEqual(samples[0]);
  });

  it('survives the clean-up of a save exactly', () => {
    expect(cleanRecording(JSON.parse(JSON.stringify(run)))).toEqual(run);
  });

  it('refuses a recording with any field wrong', () => {
    const bad: unknown[] = [null, 3, 'x', [], {},
      { ...run, h: 'zz' }, { ...run, d: 'easy' }, { ...run, n: -1 }, { ...run, n: 1e9 }, { ...run, n: 1.5 }, { ...run, s: NaN },
      { ...run, c: '9' }, { ...run, c: '000000000' }, { ...run, c: 0 }, { ...run, k: '' }, { ...run, k: '!!!!' }, { ...run, k: 'abc' },
      { ...run, k: 'A'.repeat(MAX_SAMPLES * 4 + 4) }, { ...run, k: 7 }];
    for (const v of bad) expect(cleanRecording(v)).toBeNull();
    // Extra fields do not come through.
    expect(cleanRecording({ ...run, name: '<img>' })).toEqual(run);
  });

  it('never decodes into something the game could not have made', () => {
    expect(decode(btoa('\xff\xff\xff'))).toEqual([{ x: 4.35, n: 9999, formation: 2 }]);
    expect(decode('%%%')).toEqual([]);
    expect(decode(btoa('\x00'.repeat(MAX_SAMPLES * 3 + 30)))).toHaveLength(MAX_SAMPLES);
  });

  it('keeps the best: more ducks, then more points, and always over a changed level', () => {
    expect(beats({ n: 2, s: 0 }, { n: 1, s: 99 })).toBe(true);
    expect(beats({ n: 2, s: 5 }, { n: 2, s: 5 })).toBe(false);
    const ghosts: Record<string, Recording> = {};
    expect(keepBest(ghosts, '1', fake(10, 5))).toBe(true);
    expect(keepBest(ghosts, '1', fake(9, 50))).toBe(false);
    expect(keepBest(ghosts, '1', fake(10, 6))).toBe(true);
    expect(keepBest(ghosts, '1', fake(1, 0, '11111111'))).toBe(true);
    for (let i = 0; i < 14; i++) keepBest(ghosts, `c:${i.toString(16).padStart(8, '0')}`, fake(i));
    expect(Object.keys(ghosts)).toHaveLength(11);
    expect(ghosts['c:00000003']).toBeUndefined();
    expect(ghosts['1']).toBeDefined();
  });
});

describe('ghosts in the save', () => {
  it('goes through export and import, and drops what is damaged', () => {
    const store = new Store(memory());
    store.keepGhost('2', fake(10));
    const other = new Store(memory());
    expect(other.import(store.export())).toBe(true);
    expect(other.profile.ghosts).toEqual(store.profile.ghosts);
    const p = { ...newProfile('a'), ghosts: { 1: fake(1), 2: { ...fake(1), k: '?' }, 99: fake(1), __proto__: fake(1), 'c:nothex': fake(1) } };
    expect(Object.keys(validate({ v: 3, active: 'a', profiles: [p] })!.profiles[0]!.ghosts)).toEqual(['1']);
    expect(validate({ v: 3, active: 'a', profiles: [{ ...newProfile('a'), ghosts: 'junk' }] })!.profiles[0]!.ghosts).toEqual({});
  });

  it('offers one’s own run by default, another’s only when picked, and says when the level changed', () => {
    const level = LEVELS[0]!;
    const mine = { ...newProfile('a'), ghosts: {} as Record<string, Recording> }, theirs = { ...newProfile('b'), ghosts: { 1: fake(7, 0, levelPrint(level)) } };
    const data = { v: 3, active: 'a', profiles: [mine, theirs] };
    expect(chosenRival(rivals(data, level, true), undefined)).toBeUndefined();
    expect(chosenRival(rivals(data, level, true), 'b')).toMatchObject({ id: 'b', own: false, stale: false });
    mine.ghosts['1'] = fake(3);
    const all = rivals(data, level, true);
    expect(all.map((r) => r.id)).toEqual(['a', 'b']);
    expect(chosenRival(all, undefined)).toMatchObject({ own: true, stale: true });
    expect(chosenRival(all, 'none')).toBeUndefined();
    expect(chosenRival(all, 'gone')).toMatchObject({ id: 'a' });
    expect(ghostKey(level, false)).toBe(`c:${levelPrint(level)}`);
  });
});
