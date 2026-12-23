import { describe, expect, it } from 'vitest';
import { AutoQuality } from '../src/game/quality';
import { tubFill } from '../src/render/game/cascade';

/** Feeds `seconds` of frames whose duration depends on the current settings. */
const run = (q: AutoQuality, seconds: number, frame: (q: AutoQuality) => number) => {
  for (let t = 0; t < seconds;) { const dt = frame(q); q.sample(dt); t += dt; }
};

describe('adaptive quality', () => {
  it('leaves a display locked at 30 Hz alone', () => {
    const q = new AutoQuality(() => {}, 'high');
    run(q, 40, () => 1 / 30);
    expect([q.level, q.scale]).toEqual(['high', 1]);
  });
  it('lowers the resolution, then the level, while it helps', () => {
    const q = new AutoQuality(() => {}, 'high');
    run(q, 40, (s) => 0.07 * s.scale ** 2 * (s.level === 'high' ? 1 : s.level === 'medium' ? 0.6 : 0.4));
    expect([q.level, q.scale]).toEqual(['low', 0.75]);
  });
  it('stops at the first setting that is fast enough', () => {
    const q = new AutoQuality(() => {}, 'high');
    run(q, 40, (s) => (s.scale < 1 ? 0.016 : 0.025));
    expect([q.level, q.scale]).toEqual(['high', 0.75]);
  });
});

describe('bathtub', () => {
  it('is a decent bath with one star and marks the other two', () => {
    expect(tubFill(1, [50, 100])).toBeGreaterThanOrEqual(0.45);
    expect(tubFill(50, [50, 100])).toBeCloseTo(0.72);
    expect(tubFill(100, [50, 100])).toBeCloseTo(0.95);
    expect(tubFill(9000, [50, 100])).toBeLessThanOrEqual(1);
  });
});
