import { describe, expect, it } from 'vitest';
import { aheadFor, crowded, pixelsPerUnit, steady } from '../src/render/lod';
import { crush, pickOf, THIN_FROM, THIN_TO, thinned, thinning } from '../src/render/thin';

describe('the level of detail', () => {
  it('falls away at the distance where a thing shows that many pixels', () => {
    const ahead = aheadFor(30, 0.9, 1302, 52, 19.5, 13);
    expect(pixelsPerUnit(1302, 52, Math.hypot(19.5, ahead + 13)) * 0.9).toBeCloseTo(30);
    expect(aheadFor(20, 0.9, 1302, 52, 19.5, 13)).toBeGreaterThan(ahead);
    expect(aheadFor(30, 0.9, 700, 52, 19.5, 13)).toBeLessThan(ahead);
  });

  it('does not flicker about a line', () => {
    expect(steady(25, 27)).toBe(25);
    expect(steady(25, 30)).toBe(30);
    expect(crowded(false, 25, 24)).toBe(true);
    expect(crowded(true, 22, 24)).toBe(true);
    expect(crowded(true, 10, 24)).toBe(false);
  });
});

describe('a far crowd drawn smaller in number', () => {
  const crowd = [...Array(1000)].map((_, i) => pickOf((i / 1000) * Math.PI * 2));
  const area = (t: number) => crowd.reduce((sum, pick) => sum + thinned(t, pick) ** 2, 0) / crowd.length;

  it('covers the same ground all the way', () => {
    for (let ahead = THIN_FROM - 4; ahead <= THIN_TO + 4; ahead++) expect(area(thinning(ahead))).toBeCloseTo(1, 1);
    expect(crowd.filter((pick) => thinned(1, pick) > 0).length).toBeCloseTo(600, -2);
  });

  it('leaves everyone as they are within reach', () => {
    for (const pick of crowd) expect(thinned(thinning(THIN_FROM), pick)).toBe(1);
  });

  it('never jumps', () => {
    for (const pick of [0.1, 0.59, 0.61, 0.99]) {
      for (let ahead = THIN_FROM - 1; ahead < THIN_TO + 1; ahead += 0.1) {
        expect(Math.abs(thinned(thinning(ahead + 0.1), pick) - thinned(thinning(ahead), pick))).toBeLessThan(0.08);
      }
    }
  });

  it('is only done to a crowd, and little by little', () => {
    const after = (afar: number) => { let c = 0; for (let i = 0; i < 120; i++) c = crush(c, afar, 1 / 60); return c; };
    expect(after(30)).toBe(0);
    expect(after(200)).toBe(1);
    expect(crush(0, 200, 1 / 60)).toBeLessThan(0.05);
    expect(crush(1, 0, 1 / 60)).toBeGreaterThan(0.95);
  });
});
