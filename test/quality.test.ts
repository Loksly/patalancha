import { describe, expect, it } from 'vitest';
import { AutoQuality } from '../src/game/quality';
import { tubFill } from '../src/render/game/cascade';

/** Feeds `seconds` of frames whose duration depends on the current settings. */
const run = (q: AutoQuality, seconds: number, frame: (q: AutoQuality) => number) => {
  for (let t = 0; t < seconds;) { const dt = frame(q); q.sample(dt); t += dt; }
};
const make = (level: 'medium' | 'high', device = 3, seen: string[] = []) => {
  const q: AutoQuality = new AutoQuality(() => seen.push(`${q.level}@${q.ratio}`), level, false, device);
  return q;
};

describe('adaptive quality', () => {
  it('leaves a display locked at 30 Hz as it found it', () => {
    const q = make('high');
    run(q, 60, () => 1 / 30);
    expect([q.level, q.ratio]).toEqual(['high', 2]);
  });
  it('steps down while it helps', () => {
    const q = make('high');
    run(q, 40, (s) => (s.level === 'low' ? 0.016 : 0.012 + 0.012 * s.ratio));
    expect(q.level).toBe('low');
  });
  it('earns more on a steady device, one step at a time, to the top', () => {
    const seen: string[] = [];
    const q = make('medium', 3, seen);
    run(q, 60, () => 1 / 60);
    expect(seen).toEqual(['medium@2', 'high@1.5', 'high@2']);
  });
  it('goes back from a step that cost frames and does not retry it', () => {
    const seen: string[] = [];
    const q = make('medium', 3, seen);
    run(q, 120, (s) => (s.level === 'high' ? 0.03 : 1 / 60));
    expect([q.level, q.ratio]).toEqual(['medium', 2]);
    expect(seen.filter((s) => s.startsWith('high'))).toHaveLength(1);
  });
  it('waits for a calm moment to step up', () => {
    const seen: string[] = [];
    const q = make('medium', 3, seen);
    for (let i = 0; i < 1200; i++) q.sample(1 / 60, false);
    expect(seen).toEqual([]);
    q.calm();
    expect(seen).toEqual(['medium@2']);
  });
  it('does not climb when the GPU timer shows no headroom', () => {
    const q = make('medium');
    for (let i = 0; i < 1200; i++) q.sample(1 / 60, true, 11);
    expect(q.ratio).toBe(1.5);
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
