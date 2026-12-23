/** Watches frame times and trades resolution first, then effects, to keep 60 fps. */
import type { Quality } from '../render/stage';

export class AutoQuality {
  level: Quality;
  scale = 1;
  private samples: number[] = [];
  private elapsed = 0;
  private settle = 3;

  constructor(private readonly apply: () => void, readonly fixed?: Quality) {
    const touch = matchMedia('(pointer: coarse)').matches, cores = navigator.hardwareConcurrency || 4;
    this.level = fixed ?? (touch ? 'medium' : cores < 4 ? 'medium' : 'high');
  }

  get dpr(): number {
    const cap = this.level === 'low' ? 1.25 : this.level === 'medium' ? 1.5 : 2;
    return Math.min(cap, devicePixelRatio || 1) * this.scale;
  }

  sample(dt: number): void {
    if (this.fixed || dt > 0.25) return;
    if (this.settle > 0) { this.settle -= dt; return; }
    this.samples.push(dt);
    if ((this.elapsed += dt) < 2) return;
    const sorted = this.samples.sort((a, b) => a - b);
    const p95 = sorted[Math.floor(sorted.length * 0.95)]!;
    this.samples = [];
    this.elapsed = 0;
    if (p95 <= 0.02) return;
    if (this.scale > 0.75) this.scale = Math.max(0.75, this.scale - 0.125);
    else if (this.level === 'high') this.level = 'medium';
    else if (this.level === 'medium') this.level = 'low';
    else return;
    this.settle = 1;
    this.apply();
  }
}
