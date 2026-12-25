import { describe, expect, it } from 'vitest';
import { setLang, t } from '../src/i18n';
import { LEVELS } from '../src/levels';
import {
  award, BADGES, badgeValue, book, chestState, emptyRun, FEATHERS_PER_TILE, LEGEND_START, liveMedals, nextRun, place, slidesDue, RunTracker, thresholds, tierFor,
  type Outcome,
} from '../src/progress';
import { beenHome, HOME_BOSS, homeDue } from '../src/progress/slides';
import { pathCounts } from '../src/progress/badges';
import { createBot, createGame, step } from '../src/sim';
import { KEY, newProfile, Store, validate, type Profile, type StorageLike } from '../src/store';

const memory = (seed: Record<string, string> = {}): StorageLike => {
  const map = new Map(Object.entries(seed));
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
};
const fresh = (): Profile => newProfile('a');
/** The level or course that comes next; a slide is not one. */
const upNext = (p: Profile) => {
  const run = nextRun(p, LEVELS);
  if (run.kind === 'slide') throw new Error('a slide is due');
  return run;
};
const won = (level: number, stars = 1, more: Partial<Outcome> = {}): Outcome => ({ level, won: true, stars, score: 100, pearls: 0, ...more });

describe('ranks', () => {
  it('walks ten tiles a rank and never ends in the last', () => {
    expect(place(0)).toMatchObject({ index: 0, rank: 0, tile: 1, into: 0, need: 30 });
    expect(place(299)).toMatchObject({ rank: 0, tile: 10, into: 29 });
    expect(place(300)).toMatchObject({ rank: 1, tile: 1, into: 0, need: 50 });
    const toLegend = Object.values(FEATHERS_PER_TILE).slice(0, 7).reduce((a, per) => a + per * 10, 0);
    expect(place(toLegend)).toMatchObject({ index: LEGEND_START, rank: 7, tile: 1 });
    expect(place(toLegend + 250 * 99)).toMatchObject({ rank: 7, tile: 100 });
    for (const junk of [-5, NaN, Infinity]) expect(place(junk).index).toBe(0);
  });

  it('never goes back as feathers come in', () => {
    let last = 0;
    for (let f = 0; f < 20_000; f += 13) {
      expect(place(f).index).toBeGreaterThanOrEqual(last);
      last = place(f).index;
    }
  });
});

describe('booking a run', () => {
  it('pays wins, half for a level again, and a little for a near miss', () => {
    const p = fresh();
    // 20 + 2 stars, plus the bronze of traveller.
    expect(book(p, won(1, 2), LEVELS).to).toBe(40 + 40);
    const again = book(p, won(1, 2), LEVELS);
    expect(again.to - again.from).toBe(20);
    const lost = book(p, { ...won(2), won: false, stars: 0, pastHalf: true }, LEVELS);
    expect(lost.to - lost.from).toBe(5);
    const early = book(p, { ...won(2), won: false, stars: 0 }, LEVELS);
    expect(early.to).toBe(early.from);
  });

  it('pays each new path once, and a boss once', () => {
    const p = fresh();
    const first = book(p, { ...won(2), won: false, paths: 1 }, LEVELS);
    expect(first.to - first.from).toBe(25);
    const same = book(p, { ...won(2), won: false, paths: 1 }, LEVELS);
    expect(same.to).toBe(same.from);
    const boss = book(p, won(6, 1), LEVELS);
    expect(boss.medals.map((m) => m.id)).toContain('bosses');
    expect(boss.to - boss.from).toBe(30 + 100 + 40 + 40);
    const after = book(p, won(6, 1), LEVELS);
    expect(after.to - after.from).toBe(15);
  });

  it('pays in full what Play hands out, even a level already won, but its boss only once', () => {
    const p = fresh();
    book(p, won(6, 3), LEVELS);
    const again = book(p, won(6, 3, { offered: true }), LEVELS);
    expect(again.to - again.from).toBe(50);
  });

  it('does not call it a close win when one duck always survives', () => {
    const p = fresh();
    book(p, won(1, 1, { splash: true, run: { ...emptyRun(), left: 1 } }), LEVELS);
    expect(p.stats.close).toBe(-1);
    book(p, won(1, 1, { run: { ...emptyRun(), left: 3 } }), LEVELS);
    expect(p.stats.close).toBe(3);
  });

  it('can reach every path it asks for, also with two forks in a level', () => {
    const forked = LEVELS.find((l) => l.items.some((i) => i.t === 'fork'))!, fork = forked.items.find((i) => i.t === 'fork')!;
    const twice = { ...forked, items: [fork, fork] };
    expect(pathCounts([twice])).toEqual(pathCounts([{ ...forked, items: [fork] }]));
  });

  it('pays a slide by its rings', () => {
    for (const [rings, feathers] of [[0, 10], [0.5, 20], [1, 30]] as const) {
      const p = fresh();
      // The 40 on top are the bronze of the traveller badge.
      expect(book(p, won(500, 0, { kind: 'slide', rings }), LEVELS).to).toBe(feathers + 40);
    }
  });

  it('counts a generated course without remembering it as a level', () => {
    const p = fresh();
    const gain = book(p, won(500, 3, { run: { ...emptyRun(), kills: 10, left: 4, formations: 7 } }), LEVELS);
    expect(gain.to).toBeGreaterThanOrEqual(50);
    expect([p.stars, p.best, p.unlocked, p.stats.wins, p.stats.shifter, p.stats.close]).toEqual([{}, {}, 1, 1, 1, 4]);
  });

  it('remembers brave paths only when they were won', () => {
    const p = fresh();
    book(p, { ...won(2), won: false, paths: 2, choices: [1] }, LEVELS);
    expect(p.brave).toEqual({});
    book(p, won(2, 1, { paths: 2, choices: [1] }), LEVELS);
    expect(p.brave).toEqual({ 2: 2 });
  });

  it('pays every tier on the way and never takes a badge back', () => {
    const p = fresh();
    p.stats.ducks = 700;
    const medals = award(p, LEVELS);
    expect(medals).toEqual([{ id: 'patosaur', tier: 3 }]);
    expect(p.feathers).toBe(40 + 80 + 150);
    p.stats.ducks = 0;
    expect(award(p, LEVELS)).toEqual([]);
    expect(p.badges.patosaur).toBe(3);
  });

  it('keeps every badge reachable in order', () => {
    for (const id of BADGES) {
      const at = thresholds(id, LEVELS);
      const sorted = [...at].sort((a, b) => (id === 'dry' || id === 'close' ? b - a : a - b));
      expect([id, at]).toEqual([id, sorted]);
      expect(new Set(at).size).toBe(3);
      expect(tierFor(id, badgeValue(id, fresh(), LEVELS), LEVELS)).toBe(0);
    }
  });
});

describe('the list of levels', () => {
  it('names every level and every tip in both languages', () => {
    for (const lang of ['es', 'en'] as const) {
      setLang(lang);
      for (const key of LEVELS.flatMap((l) => [`level.${l.id}`, ...(l.tips ?? []).map((tip) => tip.key)])) expect(t(key), `${lang} ${key}`).not.toBe(key);
    }
  });
});

describe('what comes next', () => {
  it('opens level 19 to a player who had finished 18 before the sewer was there', () => {
    const p = fresh(), before = LEVELS.filter((l) => l.id <= 18);
    for (let id = 1; id <= 18; id++) book(p, won(id, 2), before);
    for (let i = 0; i < 8 && nextRun(p, LEVELS).kind === 'slide'; i++) book(p, won(0, 0, { kind: 'slide', rings: 1 }), LEVELS);
    expect(p.unlocked).toBe(19);
    expect(upNext(p)).toMatchObject({ kind: 'level', level: { id: 19 } });
  });

  it('offers the first level not beaten, then courses that move on with each win', () => {
    const p = fresh();
    expect(nextRun(p, LEVELS)).toMatchObject({ kind: 'level', level: { id: 1 } });
    for (let id = 1; id <= 5; id++) book(p, won(id, id === 4 ? 1 : 3), LEVELS);
    expect(upNext(p).level.id).toBe(6);
    book(p, won(6, 3), LEVELS);
    // The plug is out: down the drain before anything else, and La Cocina is where it comes out.
    expect(nextRun(p, LEVELS)).toMatchObject({ kind: 'slide', n: 0 });
    book(p, won(0, 0, { kind: 'slide', rings: 1 }), LEVELS);
    const ride = () => book(p, won(0, 0, { kind: 'slide', rings: 1 }), LEVELS);
    for (const { id } of LEVELS.slice(6)) {
      // The end of a rank owes a slide of its own.
      if (nextRun(p, LEVELS).kind === 'slide') ride();
      expect(upNext(p)).toMatchObject({ kind: 'level', level: { id } });
      book(p, won(id, 3), LEVELS);
    }
    // After the last boss there is a slide too.
    expect(nextRun(p, LEVELS).kind).toBe('slide');
    ride();
    const first = upNext(p);
    expect(first.kind).toBe('course');
    expect(first.level.course?.rank).toBe(place(p.feathers).rank);
    expect(upNext(p).level).toEqual(first.level);
    book(p, { ...won(first.level.id, 2), kind: first.kind }, LEVELS);
    expect(upNext(p).level.tips).not.toEqual(first.level.tips);
    expect(p.stars[String(first.level.id)]).toBeUndefined();
  });

  it('takes whoever had finished the kitchen, and was on the courses, to the pool', () => {
    const p = fresh();
    for (let id = 1; id <= 12; id++) {
      book(p, won(id, 2), LEVELS);
      if (slidesDue(p, LEVELS).length) book(p, won(0, 0, { kind: 'slide', rings: 1 }), LEVELS);
    }
    if (slidesDue(p, LEVELS).length) book(p, won(0, 0, { kind: 'slide', rings: 1 }), LEVELS);
    expect(upNext(validate({ v: 3, active: p.id, profiles: [p] })!.profiles[0]!)).toMatchObject({ kind: 'level', level: { id: 13 } });
  });
});

describe('the way home', () => {
  const last = { ...LEVELS.find((l) => l.boss)!, id: HOME_BOSS };
  const all = [...LEVELS.filter((l) => l.id !== HOME_BOSS), last];
  const done = (): Profile => ({ ...fresh(), stars: { 6: 1, [HOME_BOSS]: 1 } });

  it('is owed after the last boss, and may be watched again once ridden', () => {
    const p = done();
    expect([homeDue(p, all), beenHome(p, all)]).toEqual([true, false]);
    book(p, won(0, 0, { kind: 'slide', rings: 1 }), all);
    expect([homeDue(p, all), beenHome(p, all)]).toEqual([false, true]);
  });

  it('never shows while that level is not built', () => {
    const before = LEVELS.filter((l) => l.id !== HOME_BOSS);
    const p = { ...done(), slid: [`boss${HOME_BOSS}`] };
    expect([homeDue(done(), before), beenHome(p, before)]).toEqual([false, false]);
  });
});

describe('when the slide comes out', () => {
  const beaten = (): Profile => ({ ...fresh(), stars: { 6: 1 } });
  const ride = (p: Profile) => book(p, won(0, 0, { kind: 'slide', rings: 1 }), LEVELS);

  it('not before Don Tapón gives way, however far the duck has got', () => {
    const p = { ...fresh(), feathers: 5000, stars: { 1: 3 } };
    expect(slidesDue(p, LEVELS)).toEqual([]);
  });

  it('once for whoever had beaten him already, settling every rank left behind at once', () => {
    const p = { ...beaten(), feathers: 5000 };
    expect(slidesDue(p, LEVELS).length).toBeGreaterThan(1);
    ride(p);
    expect([slidesDue(p, LEVELS), p.rides]).toEqual([[], 1]);
  });

  it('again at the last tile of each rank, once', () => {
    const p = beaten();
    ride(p);
    p.feathers = 269;
    expect(slidesDue(p, LEVELS)).toEqual([]);
    p.feathers = 270;
    expect(slidesDue(p, LEVELS)).toEqual(['rank0']);
    // Riding into the next rank is not a second reason.
    ride(p);
    expect([slidesDue(p, LEVELS), p.rides]).toEqual([[], 2]);
  });

  it('after Chef Grasa too, and his medal for bosses only goes up', () => {
    const p = { ...beaten(), unlocked: 12, badges: { bosses: 1 as const } };
    ride(p);
    book(p, won(12, 1), LEVELS);
    expect(slidesDue(p, LEVELS)).toContain('boss12');
    expect(p.badges.bosses).toBe(2);
  });

  it('is still owed after a reload until the ride is finished', () => {
    const store = memory(), first = new Store(store);
    first.profile.stars['6'] = 1;
    first.save();
    expect(nextRun(new Store(store).profile, LEVELS).kind).toBe('slide');
    const again = new Store(store);
    again.finish({ kind: 'slide', rings: 1, level: 0, won: true, stars: 0, score: 0, pearls: 3 });
    const after = new Store(store).profile;
    expect([after.slid, after.rides, after.pearls, slidesDue(after, LEVELS)]).toEqual([['boss6'], 1, 3, []]);
  });
});

describe('a list that grows', () => {
  it('offers the new levels to somebody who had already gone on to courses', () => {
    const before = LEVELS.slice(0, 6), p = fresh();
    const afterSlides = (levels: typeof LEVELS) => {
      for (let run = nextRun(p, levels); ; run = nextRun(p, levels)) {
        if (run.kind !== 'slide') return run;
        book(p, won(0, 0, { kind: 'slide', rings: 1 }), levels);
      }
    };
    for (let id = 1; id <= 6; id++) book(p, won(id, 2), before);
    for (let k = 0; k < 4; k++) {
      const run = afterSlides(before);
      expect(run.kind).toBe('course');
      book(p, { ...won(run.level.id, 2), kind: run.kind }, before);
    }
    expect(afterSlides(LEVELS)).toMatchObject({ kind: 'level', level: { id: 7 } });
  });
});

describe('chests', () => {
  it('open once, when their stars are there', () => {
    const s = new Store(memory());
    expect(s.openChest('1a')).toBeNull();
    for (let id = 1; id <= 5; id++) s.finish(won(id, 3));
    const pearls = s.profile.pearls;
    expect(chestState(s.profile, '1b')).toBe('ready');
    expect(s.openChest('1b')).toEqual({ pearls: 120, skin: 'pirate' });
    expect(s.openChest('1b')).toBeNull();
    expect([s.profile.pearls - pearls, s.profile.skins, s.profile.badges.stylist]).toEqual([120, ['classic', 'pirate'], 1]);
  });
});

describe('the run tracker', () => {
  it('watches a whole level without changing it', () => {
    const play = (watch: boolean) => {
      const g = createGame(LEVELS[1]!), bot = createBot('expert'), tracker = new RunTracker();
      while (g.phase === 'play') {
        step(g, bot(g));
        if (watch) tracker.watch(g);
      }
      return { g, run: tracker.run };
    };
    const { g, run } = play(true), plain = play(false).g;
    expect([g.flock.n, g.score, g.kills]).toEqual([plain.flock.n, plain.score, plain.kills]);
    expect(run.kills).toBe(g.kills);
    expect(run.left).toBe(g.flock.n);
    expect(run.ducks).toBeGreaterThanOrEqual(g.flock.n);
    expect(run.chain).toBeGreaterThan(0);
    expect(run.pearls).toBeGreaterThan(0);
  });
});

describe('save format 3', () => {
  const v2 = (profile: Record<string, unknown>) => memory({ [KEY]: JSON.stringify({ v: 2, active: 'a', profiles: [{ id: 'a', ...profile }] }) });

  it('credits what was already played', () => {
    const s = new Store(v2({ unlocked: 7, stars: { 1: 3, 2: 2, 6: 1 }, paths: { 2: 3 }, skins: ['classic', 'pirate'] }));
    const p = s.profile;
    expect(s.recovered).toBe(false);
    // Runs 50 + 40 + 30, two paths, one boss; bronze for traveller, constellation, bosses and stylist.
    expect([p.feathers, p.seen, p.welcome]).toEqual([120 + 50 + 100 + 4 * 40, 430, true]);
    expect(p.badges).toEqual({ traveller: 1, constellation: 1, bosses: 1, stylist: 1 });
    expect([p.stats.wins, p.brave]).toEqual([3, {}]);
  });

  it('has nothing to say to somebody who never won', () => {
    const p = new Store(v2({})).profile;
    expect([p.feathers, p.welcome]).toEqual([0, false]);
  });

  it('survives hostile files', () => {
    const s = new Store(memory());
    for (const profiles of ['x', [null, 3, []], [{ id: 'a', stars: 'no', paths: [9], skins: {} }]]) {
      expect(() => s.import(JSON.stringify({ v: 2, profiles }))).not.toThrow();
    }
    for (const v of [-1e9, 0.5, 2.5, '3', null]) expect(s.import(JSON.stringify({ v, profiles: [{ id: 'a' }] }))).toBe(false);
    const data = validate({
      v: 3,
      profiles: [{
        id: 'a', feathers: 1e99, seen: -4, stats: { wins: 'many', dry: -9, unbeatable: {} }, brave: { 1: 99 }, storm: [1],
        badges: { traveller: 9, nope: 3, broom: 'gold' }, shown: ['broom', 'traveller', 'traveller'], chests: ['1a', '9z', 4], welcome: 'yes',
      }],
    })!.profiles[0]!;
    expect([data.feathers, data.seen, data.stats.wins, data.stats.dry, data.brave, data.storm]).toEqual([1e9, 0, 0, -1, { 1: 7 }, {}]);
    expect([data.badges, data.shown, data.chests, data.welcome]).toEqual([{ traveller: 3 }, ['traveller'], ['1a'], false]);
    expect(place(data.feathers).rank).toBe(7);
  });

  it('round-trips', () => {
    const a = new Store(memory());
    a.finish(won(1, 3, { run: { ...emptyRun(), ducks: 160, unbeatable: 6.7, left: 2 } }));
    const b = new Store(memory());
    expect(b.import(a.export())).toBe(true);
    expect(b.data).toEqual(a.data);
  });
});

describe('badges reached during a run', () => {
  it('says only what the run can no longer lose, and writes nothing', () => {
    const p = fresh();
    p.stats.kills = 900;
    const run = { ...emptyRun(), ducks: 160, chain: 2, kills: 120, left: 1, lost: 0 };
    const medals = liveMedals(p, run, LEVELS);
    expect(medals).toEqual([{ id: 'patosaur', tier: 1 }, { id: 'broom', tier: 1 }]);
    expect(p).toEqual({ ...fresh(), stats: { ...fresh().stats, kills: 900 } });
    p.badges.patosaur = 1;
    expect(liveMedals(p, run, LEVELS).map((m) => m.id)).toEqual(['broom']);
  });
});
