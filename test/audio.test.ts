import { describe, expect, it } from 'vitest';
import { Director, LIMITS, MAX_VOICES, Voices, type Cue } from '../src/audio/director';
import { vibration } from '../src/audio/haptics';
import { Ev, EventQueue } from '../src/sim/events';

const queue = (types: [Ev, number?, number?][]) => {
  const q = new EventQueue();
  for (const [type, a = 0, b = 0] of types) q.push(type, 0, 0, a, b);
  return q;
};

describe('voices', () => {
  it('never exceed their cap, and space themselves out', () => {
    const v = new Voices();
    let started = 0;
    for (let t = 0; t < 0.19; t += 0.001) if (v.claim('quack', t)) started++;
    expect(started).toBe(3);
    for (let t = 0.19; t < 0.2; t += 0.001) v.claim('quack', t);
    expect(v.playing).toBeLessThanOrEqual(LIMITS.quack.voices);
  });
  it('have a ceiling across all sounds', () => {
    const v = new Voices();
    for (const name of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) for (let i = 0; i < 8; i++) v.claim(name, i * LIMITS[name].gap * 1.01);
    expect(v.playing).toBeLessThanOrEqual(MAX_VOICES);
  });
  it('tell how many requests a sound stands for', () => {
    const v = new Voices();
    expect(v.claim('plop', 0)).toBe(1);
    for (let i = 0; i < 9; i++) expect(v.claim('plop', 0.001)).toBe(0);
    expect(v.claim('plop', 1)).toBe(10);
  });
});

describe('director', () => {
  it('turns a horde dying at once into one slightly bigger plop', () => {
    const d = new Director(), out: Cue[] = [];
    const q = queue(Array.from({ length: 300 }, () => [Ev.Kill] as [Ev]));
    d.direct(out, q.list, q.length, 1, 0);
    d.direct(out, q.list, q.length, 1, 1);
    expect(out.map((c) => c.name)).toEqual(['plop', 'plop']);
    expect(out[1]!.level).toBeGreaterThan(out[0]!.level);
    expect(out[1]!.level).toBeLessThanOrEqual(1.3);
  });
  it('raises the plop with the combo, and each pearl in a string', () => {
    const d = new Director(), out: Cue[] = [];
    const kill = queue([[Ev.Kill]]), pearl = queue([[Ev.Pearl]]);
    d.direct(out, kill.list, 1, 1, 0);
    d.direct(out, kill.list, 1, 4, 1);
    expect(out[1]!.step).toBeGreaterThan(out[0]!.step);
    out.length = 0;
    for (const t of [2, 2.2, 2.4, 5]) d.direct(out, pearl.list, 1, 1, t);
    expect(out.map((c) => c.step)).toEqual([0, 1, 2, 0]);
  });
  it('plays gates up or down, and a small blast as a pop', () => {
    const d = new Director(), out: Cue[] = [];
    const q = queue([[Ev.Gate, 5, 1], [Ev.Gate, -5, 0], [Ev.Blast, 1], [Ev.Blast, 3]]);
    d.direct(out, q.list, q.length, 1, 0);
    expect(out.map((c) => c.name)).toEqual(['gateUp', 'gateDown', 'pop', 'bomb']);
  });
});

describe('haptics', () => {
  it('buzzes for what matters only', () => {
    expect(vibration(queue([[Ev.Kill], [Ev.Pearl]]).list, 2)).toBeNull();
    expect(vibration(queue([[Ev.DuckLost], [Ev.Blast, 3]]).list, 2)).toBe(12);
    expect(vibration(queue([[Ev.Blast, 3]]).list, 1)).toBe(35);
  });
});
