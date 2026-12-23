/**
 * Watches frame times and trades resolution first, then effects, to keep 60 fps.
 * Every trade must pay off: if lowering the resolution does not speed frames up, the display or the
 * CPU is the limit (a screen locked at 30 Hz, say), so everything goes back and the watching stops.
 */
import type { Quality } from '../render/stage';

const WINDOW = 2, SLOW = 0.02, GAIN = 0.92;

export class AutoQuality {
  scale = 1;
  private samples: number[] = [];
  private elapsed = 0;
  private settle = 3;
  /** p95 before the resolution trial, while one is running. */
  private trial = 0;
  private done = false;

  constructor(private readonly apply: () => void, public level: Quality, private readonly fixed = false) {}

  sample(dt: number): void {
    if (this.fixed || this.done || dt > 0.25) return;
    if (this.settle > 0) { this.settle -= dt; return; }
    this.samples.push(dt);
    if ((this.elapsed += dt) < WINDOW) return;
    const sorted = this.samples.sort((a, b) => a - b);
    const p95 = sorted[Math.floor(sorted.length * 0.95)]!;
    this.samples = [];
    this.elapsed = 0;
    if (this.trial) {
      if (p95 > SLOW && p95 > this.trial * GAIN) {
        this.scale = 1;
        this.done = true;
        this.apply();
      }
      this.trial = 0;
      return;
    }
    if (p95 <= SLOW) return;
    if (this.scale > 0.75) { this.scale = 0.75; this.trial = p95; }
    else if (this.level === 'high') this.level = 'medium';
    else if (this.level === 'medium') this.level = 'low';
    else return;
    this.settle = 1;
    this.apply();
  }
}

export function deviceQuality(): Quality {
  const touch = matchMedia('(pointer: coarse)').matches, cores = navigator.hardwareConcurrency || 4;
  return touch || cores < 4 ? 'medium' : 'high';
}

export function pixelRatio(q: AutoQuality): number {
  const cap = q.level === 'low' ? 1.25 : q.level === 'medium' ? 1.5 : 2;
  return Math.min(cap, devicePixelRatio || 1) * q.scale;
}
