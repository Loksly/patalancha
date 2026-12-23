/**
 * Sculpting every model takes a while on a phone, so only what the menu shows is made at once. The
 * rest is queued and built one model per idle slice, or all at once if play starts first.
 */
import { BufferGeometry } from 'three';
import type { Herd } from './materials';

export class Forge {
  private jobs: (() => void)[] = [];

  /** Give `herd` its model later. It draws nothing until then. */
  later(herd: Herd, make: () => BufferGeometry): Herd {
    herd.mesh.visible = false;
    this.job(() => { herd.shape(make()); herd.mesh.visible = true; });
    return herd;
  }

  job(run: () => void): void { this.jobs.push(run); }

  /** Build in idle time, then call `done`. */
  work(done: () => void): void {
    const slice = () => {
      this.jobs.shift()?.();
      if (this.jobs.length) schedule(); else done();
    };
    // The timeout keeps it moving while the menu animation leaves no idle time.
    const schedule = () => ('requestIdleCallback' in window ? requestIdleCallback(slice, { timeout: 80 }) : setTimeout(slice, 30));
    // Not before the first frame is on screen.
    requestAnimationFrame(() => setTimeout(schedule, 0));
  }

  finish(): void {
    for (const job of this.jobs.splice(0)) job();
  }
}
