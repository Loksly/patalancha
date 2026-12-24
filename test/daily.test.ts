import { describe, expect, it } from 'vitest';
import { levelPrint, type Recording } from '../src/ghost/recording';
import { LEVELS } from '../src/levels';
import { courseOf, themeOf, THEMES } from '../src/levels/courses';
import { expertWins } from '../src/levels/waves';
import { book, dayKey, isDay, MAX_DAYS, monthOf, unpaid, WAVE_PRIZE, waveOf, weekday, withDay, type Outcome } from '../src/progress';
import { TACTICS } from '../src/sim/tactics';
import { newProfile, Store, validate, type StorageLike } from '../src/store';

const year = (y: number): string[] => {
  const out: string[] = [];
  for (let day = Date.UTC(y, 0, 1); day < Date.UTC(y + 1, 0, 1); day += 86_400_000) out.push(new Date(day).toISOString().slice(0, 10));
  return out;
};
const memory = (): StorageLike & { map: Map<string, string> } => {
  const map = new Map<string, string>();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
};
const run = (n: number, h = '0000abcd'): Recording => ({ h, d: 'normal', t: 3, n, s: n * 10, c: '', k: 'ZAAB' });

describe('the wave of a date', () => {
  it('exists on any date a lost clock can show', () => {
    for (const date of ['1969-12-31', '1970-01-01', '0001-01-01', '9999-12-31']) {
      const { rank, seed, tactics } = waveOf(date);
      expect([date, courseOf(rank, seed).course]).toEqual([date, { rank, seed }]);
      expect(tactics).toHaveLength(2);
    }
  });

  it('is the same in every version', () => {
    const seen = ['2026-12-24', '2027-01-01', '2027-01-04', '2027-06-20', '2028-02-29'].map((date) => {
      const { rank, seed, tactics } = waveOf(date);
      return [date, rank, seed, tactics.join('+'), levelPrint(courseOf(rank, seed))];
    });
    expect(seen).toMatchInlineSnapshot(`
      [
        [
          "2026-12-24",
          4,
          28038,
          "early+interest",
          "46134250",
        ],
        [
          "2027-01-01",
          5,
          35014,
          "aim+interest",
          "c2ced5f6",
        ],
        [
          "2027-01-04",
          1,
          7011,
          "early+grip",
          "41b87af7",
        ],
        [
          "2027-06-20",
          7,
          49026,
          "grip+magnet",
          "5e85d878",
        ],
        [
          "2028-02-29",
          2,
          14009,
          "early+fizz",
          "fadfb86e",
        ],
      ]
    `);
  });

  it('goes from the duckling on Monday to the hardest on Sunday', () => {
    expect(weekday('2027-01-04')).toBe(0);
    expect(['2027-01-04', '2027-01-07', '2027-01-10'].map((d) => waveOf(d).rank)).toEqual([1, 4, 7]);
  });

  it('never repeats course, theme or tactics two days running, and shows everything in a year', () => {
    for (const y of [2027, 2028, 2031]) {
      const waves = year(y).map(waveOf);
      waves.slice(1).forEach((w, i) => {
        const before = waves[i]!;
        expect(w.seed, w.date).not.toBe(before.seed);
        expect(themeOf(w.seed), w.date).not.toBe(themeOf(before.seed));
        expect(w.tactics, w.date).not.toEqual(before.tactics);
      });
      expect(new Set(waves.map((w) => themeOf(w.seed))).size).toBe(THEMES.length);
      expect(new Set(waves.flatMap((w) => w.tactics)).size).toBe(TACTICS.length);
      expect(new Set(waves.map((w) => w.seed)).size).toBe(7 * 21);
    }
  });

  it('can be won: a day a month here, every day of 2027 and every course with `npm run waves`', () => {
    for (const date of year(2027).filter((_, i) => i % 31 === 0)) {
      const { rank, seed, tactics } = waveOf(date);
      expect(expertWins(rank, seed, tactics), date).toBe(true);
    }
  }, 120_000);

  it('reads the date of the device and nothing else', () => {
    expect(dayKey(new Date(2027, 0, 5, 23, 59))).toBe('2027-01-05');
    expect(dayKey(new Date(2027, 0, 6, 0, 0))).toBe('2027-01-06');
    expect(['2027-02-28', '2028-02-29'].every(isDay)).toBe(true);
    expect([undefined, 7, '', '2027-02-29', '2027-13-01', '2027-1-1', 'today'].some(isDay)).toBe(false);
  });

  it('lays a month out Monday first', () => {
    const march = monthOf('2027-03-17');
    expect([march.blank, march.days.length, march.days[0]]).toEqual([0, 31, '2027-03-01']);
    expect([monthOf('2028-02-01').blank, monthOf('2028-02-01').days.length]).toEqual([1, 29]);
  });
});

describe('the prize of a day', () => {
  const won = (day: string): Outcome => ({ kind: 'course', level: 9000, won: true, stars: 1, score: 100, pearls: 3, day });

  it('is paid on the first win of each day, whichever way the clock goes', () => {
    const p = newProfile('a'), plain = newProfile('b');
    book(plain, { ...won('2027-01-05'), day: undefined }, LEVELS);
    expect(book(p, won('2027-01-05'), LEVELS).prize).toBe(true);
    expect([p.pearls - plain.pearls, p.feathers - plain.feathers]).toEqual([WAVE_PRIZE.pearls, WAVE_PRIZE.feathers]);
    expect(book(p, won('2027-01-05'), LEVELS).prize).toBeUndefined();
    expect(book(p, won('2027-01-03'), LEVELS).prize).toBe(true);
    expect(book(p, won('2027-01-05'), LEVELS).prize).toBeUndefined();
    expect(p.days).toEqual(['2027-01-03', '2027-01-05']);
  });

  it('is not paid for a lost run', () => {
    const p = newProfile('a');
    expect(book(p, { ...won('2027-01-05'), won: false }, LEVELS).prize).toBeUndefined();
    expect(p.days).toEqual([]);
  });

  it('remembers a limited number of days, and never pays one it may have forgotten', () => {
    let days: string[] = [];
    for (const date of [...year(2027), ...year(2028)]) days = withDay(days, date);
    expect(days).toHaveLength(MAX_DAYS);
    expect(unpaid(days, '2027-01-01')).toBe(false);
    expect(unpaid(days, '2029-01-01')).toBe(true);
  });
});

describe('what a save keeps of the wave', () => {
  it('keeps the best run of one day', () => {
    const m = memory(), s = new Store(m);
    s.keepWave('2027-01-05', run(50));
    s.keepWave('2027-01-05', run(40));
    expect(s.profile.wave).toEqual({ date: '2027-01-05', run: run(50) });
    s.keepWave('2027-01-05', run(60));
    expect(s.profile.wave!.run.n).toBe(60);
    s.keepWave('2027-01-06', run(10));
    expect(new Store(m).profile.wave).toEqual({ date: '2027-01-06', run: run(10) });
  });

  it('cleans what it reads and takes saves from before the wave', () => {
    const s = new Store(memory());
    const old = JSON.parse(s.export());
    delete old.profiles[0].wave;
    delete old.profiles[0].days;
    expect(s.import(JSON.stringify(old))).toBe(true);
    expect([s.profile.wave, s.profile.days]).toEqual([null, []]);
    const bad = (patch: object) => validate({ ...old, profiles: [{ ...old.profiles[0], ...patch }] })!.profiles[0]!;
    expect(bad({ days: ['2027-01-02', 'x', 3, '2027-01-01', '2027-01-02', '2027-02-30'] }).days).toEqual(['2027-01-01', '2027-01-02']);
    expect(bad({ days: 'x' }).days).toEqual([]);
    for (const wave of ['x', { date: 'x', run: run(1) }, { date: '2027-01-01' }, { date: '2027-01-01', run: { n: 1 } }]) expect(bad({ wave }).wave).toBeNull();
    expect(bad({ wave: { date: '2027-01-01', run: run(1), more: 1 } }).wave).toEqual({ date: '2027-01-01', run: run(1) });
  });

  it('stays small enough to be imported with every day of six players', () => {
    const s = new Store(memory());
    for (let i = 1; i < 6; i++) s.add(`P${i}`);
    let days: string[] = [];
    for (const date of [...year(2027), ...year(2028)]) days = withDay(days, date);
    for (const p of s.data.profiles) p.days = days;
    expect(s.export().length).toBeLessThan(150_000);
    expect(s.import(s.export())).toBe(true);
    expect(s.profile.days).toHaveLength(MAX_DAYS);
  });
});
