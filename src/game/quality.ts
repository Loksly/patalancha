/**
 * Keeps 60 fps while showing as much as the device can. Settings form a ladder. Slow frames step down
 * at once; a long steady stretch with headroom steps up, when nothing much is going on. A step that
 * cost frames is never tried again in the session. And every cut in resolution must pay off: if it
 * does not, the display or the CPU is the limit (a screen locked at 30 Hz, say), so it is undone and
 * the watching stops.
 */
import type { Quality } from '../render/stage';

const WINDOW = 2, SLOW = 0.02, GAIN = 0.92;
/** Steady windows before trying more, and the GPU time the next rung must be expected to stay under. */
const PATIENCE = 3, GPU_BUDGET = 12;

interface Rung { level: Quality; cap: number; scale: number }
const LADDER: Rung[] = [
  { level: 'low', cap: 1.25, scale: 0.75 }, { level: 'low', cap: 1.25, scale: 1 },
  { level: 'medium', cap: 1.5, scale: 0.75 }, { level: 'medium', cap: 1.5, scale: 1 }, { level: 'medium', cap: 2, scale: 1 },
  { level: 'high', cap: 2, scale: 0.75 }, { level: 'high', cap: 2, scale: 1 },
];

export class AutoQuality {
  private readonly ladder: Rung[];
  private index: number;
  private ceiling: number;
  private samples: number[] = [];
  private gpu: number[] = [];
  private elapsed = 0;
  private settle = 3;
  private steady = 0;
  /** p95 before the resolution trial, while one is running. */
  private trial = 0;
  private climbPending = false;
  private done = false;

  constructor(private readonly apply: () => void, level: Quality, private readonly fixed = false, private readonly device = 1) {
    const pixels = (r: Rung) => Math.min(r.cap, device) * r.scale;
    // On low density screens some rungs draw the same thing.
    this.ladder = LADDER.filter((r, i) => !LADDER.slice(0, i).some((o) => o.level === r.level && pixels(o) === pixels(r)));
    this.index = this.ladder.findIndex((r) => r.level === level && r.scale === 1);
    this.ceiling = this.ladder.length - 1;
  }

  get level(): Quality { return this.ladder[this.index]!.level; }
  get ratio(): number { const r = this.ladder[this.index]!; return Math.min(r.cap, this.device) * r.scale; }

  /** Call during play. `calm` says whether a change of settings would go unnoticed right now. */
  sample(dt: number, calm = true, gpuMs = 0): void {
    if (this.fixed || this.done || dt > 0.25) return;
    if (calm) this.calm();
    if (this.settle > 0) { this.settle -= dt; return; }
    this.samples.push(dt);
    if (gpuMs) this.gpu.push(gpuMs);
    if ((this.elapsed += dt) < WINDOW) return;
    const p95 = percentile(this.samples), gpu = percentile(this.gpu);
    this.samples = [];
    this.gpu = [];
    this.elapsed = 0;
    this.judge(p95, gpu);
  }

  /** A quiet moment (level load, result screen): the time to take a step up that is due. */
  calm(): void {
    if (!this.climbPending) return;
    this.climbPending = false;
    this.move(this.index + 1);
  }

  private judge(p95: number, gpu: number): void {
    const trial = this.trial;
    this.trial = 0;
    if (p95 > SLOW) {
      this.steady = 0;
      this.climbPending = false;
      if (trial && p95 > trial * GAIN) {
        this.done = true;
        this.move(this.index + 1);
      } else if (this.index > 0) {
        this.ceiling = this.index - 1;
        const from = this.ladder[this.index]!, to = this.ladder[this.index - 1]!;
        if (from.level === to.level) this.trial = p95;
        this.move(this.index - 1);
      }
      return;
    }
    if (++this.steady >= PATIENCE && this.index < this.ceiling && this.affordable(gpu)) this.climbPending = true;
  }

  private affordable(gpu: number): boolean {
    if (!gpu) return true; // No timer: try it, and go back if it costs frames.
    const from = this.ladder[this.index]!, to = this.ladder[this.index + 1]!;
    const pixels = (Math.min(to.cap, this.device) * to.scale) / this.ratio;
    return gpu * Math.max(1, pixels * pixels) * (to.level === from.level ? 1 : 1.4) < GPU_BUDGET;
  }

  private move(index: number): void {
    this.index = index;
    this.steady = 0;
    this.settle = 1;
    this.apply();
  }
}

const percentile = (values: number[]): number => values.length ? values.sort((a, b) => a - b)[Math.floor(values.length * 0.95)]! : 0;

export function deviceQuality(): Quality {
  const touch = matchMedia('(pointer: coarse)').matches, cores = navigator.hardwareConcurrency || 4;
  return touch || cores < 4 ? 'medium' : 'high';
}
