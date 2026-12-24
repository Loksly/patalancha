import { describe, expect, it } from 'vitest';
import { slideFor } from '../src/levels/slide';
import { DT, EDGE, LATERAL } from '../src/sim/constants';
import { createSlide, ringShare, slideBot, SLIDE_DUCKS, SLIDE_SPEED, stepSlide, type Slide, type SlideBot } from '../src/sim/slide';

function ride(rank: number, n: number, bot: SlideBot): Slide {
  const g = createSlide(slideFor(rank, n));
  while (g.phase !== 'done' && g.ticks < 60 * 60) stepSlide(g, bot(g));
  return g;
}
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

describe('the slide', () => {
  it('is the same ride for the same rank and number, and another for the next', () => {
    expect(slideFor(2, 5)).toEqual(slideFor(2, 5));
    expect(slideFor(2, 6)).not.toEqual(slideFor(2, 5));
    expect(ride(1, 1, slideBot('expert'))).toEqual(ride(1, 1, slideBot('expert')));
  });

  it('lasts 20 to 25 seconds, with two or three mouths, and can always be steered', () => {
    for (let n = 0; n < 200; n++) {
      const def = slideFor(n % 8, n);
      const seconds = def.length / SLIDE_SPEED;
      expect(seconds).toBeGreaterThanOrEqual(20);
      expect(seconds).toBeLessThanOrEqual(25);
      expect(def.splits.length).toBeGreaterThanOrEqual(2);
      expect(def.splits.length).toBeLessThanOrEqual(3);
      for (const side of [-1, 1]) {
        const way = def.rings.filter((r) => !r.side || r.side === side);
        for (let i = 1; i < way.length; i++) expect(Math.abs(way[i]!.x - way[i - 1]!.x) / ((way[i]!.s - way[i - 1]!.s) / SLIDE_SPEED)).toBeLessThan(LATERAL * 0.8);
      }
      expect(def.rings.every((r) => Math.abs(r.x) < EDGE)).toBe(true);
    }
  });

  it('cannot be lost, and pays the one who steers', () => {
    const expert: number[] = [], clumsy: number[] = [];
    for (let n = 0; n < 40; n++) {
      const a = ride(n % 8, n, slideBot('expert')), b = ride(n % 8, n, slideBot('clumsy', n + 1));
      for (const g of [a, b]) {
        expect(g.phase).toBe('done');
        expect(g.ducks).toBeGreaterThanOrEqual(SLIDE_DUCKS);
      }
      expect(ringShare(a)).toBeGreaterThan(0.9);
      expert.push(a.ducks);
      clumsy.push(b.ducks);
    }
    expect(mean(expert)).toBeGreaterThan(mean(clumsy) * 2);
  });

  it('makes the golden mouth worth it only when its rings are caught', () => {
    /** The same ride, always one mouth or the other; `aim` false swims straight down the middle of it. */
    const through = (n: number, golden: boolean, aim: boolean) => {
      const expert = slideBot('expert');
      return ride(3, n, (g) => {
        const k = g.def.splits.findIndex((p) => p.s + p.length > g.s && p.s - g.s < 20);
        if (k < 0) return expert(g);
        const side = golden ? g.def.splits[k]!.gold : -g.def.splits[k]!.gold;
        const ring = g.def.rings.slice(g.next).find((r) => r.side === side);
        return aim && ring ? ring.x : side * 2.3;
      }).ducks;
    };
    const all = [...Array(20).keys()];
    expect(mean(all.map((n) => through(n, true, true)))).toBeGreaterThan(mean(all.map((n) => through(n, false, true))) * 1.1);
    expect(mean(all.map((n) => through(n, true, false)))).toBeLessThan(mean(all.map((n) => through(n, false, false))));
  });

  it('ignores a target that is not a number', () => {
    const g = createSlide(slideFor(0, 0));
    stepSlide(g, NaN);
    expect(g.x).toBe(0);
    expect(g.s).toBeCloseTo(SLIDE_SPEED * DT);
  });

  it('still builds exactly what was published', () => {
    // FNV-1a over everything in the slide, to a thousandth. A change here needs a new version beside it.
    const print = (rank: number): string => {
      let hash = 0x811c9dc5;
      for (let n = 0; n < 24; n++) {
        for (const c of JSON.stringify(slideFor(rank, n), (_k, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v))) hash = Math.imul(hash ^ c.charCodeAt(0), 0x01000193) >>> 0;
      }
      return hash.toString(16);
    };
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(print)).toEqual(['b16060a', '25daf76c', 'cca032e8', 'd6780cb7', '6c505704', '18c188ba', 'efb7e9d0', '36002e75']);
  });
});
