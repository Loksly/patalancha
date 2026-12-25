/**
 * Sculpting every model takes a while on a phone, so only what the menu shows is made at once. The
 * rest is sculpted by a worker after the first frame. Should play start before it is done, whatever
 * play cannot do without is made on the spot. Without a worker, one model per idle slice.
 */
import { BufferGeometry } from 'three';
import type { Herd } from './materials';
import { unpack } from './geometryWire';
import { build, type Recipe } from './recipes';
import workerUrl from 'virtual:sculpt-worker';
import type { Delivery, Order } from './sculpt.worker';

interface Job { id: number; recipe: Recipe; use: (g: BufferGeometry) => void; urgent: boolean }

export class Forge {
  private readonly waiting = new Map<number, Job>();
  private next = 1;
  private worker?: Worker;
  private working = false;
  private done?: () => void;

  /** Give `herd` its model later. It draws nothing until then. */
  later(herd: Herd, recipe: Recipe): Herd {
    herd.mesh.visible = false;
    this.order(recipe, (g) => { herd.shape(g); herd.mesh.visible = true; });
    return herd;
  }

  /** `urgent` models are in play from the first second of a level; the others can arrive when they arrive. */
  order(recipe: Recipe, use: (g: BufferGeometry) => void, urgent = true): void {
    const job = { id: this.next++, recipe, use, urgent };
    this.waiting.set(job.id, job);
    if (this.working) this.send(job);
  }

  /** Start on the queue, once the first frame is on screen, and call `done` when it is empty. */
  work(done: () => void): void {
    this.done = done;
    requestAnimationFrame(() => setTimeout(() => {
      this.working = true;
      this.hire();
      for (const job of this.waiting.values()) this.send(job);
      this.settle();
    }, 0));
  }

  /** Whether the queue is being worked on: before that, waiting for it would wait for ever. */
  get started(): boolean { return this.working; }

  /** Make here and now whatever cannot wait. */
  finish(): void {
    for (const job of [...this.waiting.values()]) if (job.urgent || !this.worker) this.make(job);
  }

  private readonly idlers: { all: boolean; done: () => void }[] = [];
  /** Resolves once everything urgent ordered so far has arrived; with `all`, the rest too. */
  settled(all = false): Promise<void> {
    return this.pending(all) ? new Promise((done) => this.idlers.push({ all, done })) : Promise.resolve();
  }

  private pending(all: boolean): boolean {
    for (const job of this.waiting.values()) if (all || job.urgent) return true;
    return false;
  }

  private hire(): void {
    if (this.worker || typeof Worker === 'undefined') return;
    try {
      const worker = new Worker(workerUrl, { type: 'module' });
      worker.onmessage = (e: MessageEvent<Delivery>) => {
        const job = this.waiting.get(e.data.id);
        if (!job) return;
        if (!e.data.wire) { this.make(job); return; }
        this.waiting.delete(job.id);
        job.use(unpack(e.data.wire));
        this.settle();
      };
      // A worker that will not load or dies: carry on the old way.
      worker.onerror = () => {
        worker.terminate();
        this.worker = undefined;
        for (const job of this.waiting.values()) this.send(job);
      };
      this.worker = worker;
    } catch {
      // No workers here (a page opened from disk, an old browser).
    }
  }

  private send(job: Job): void {
    if (this.worker) this.worker.postMessage({ id: job.id, recipe: job.recipe } satisfies Order);
    else this.idle(() => { if (this.waiting.has(job.id)) this.make(job); });
  }

  private make(job: Job): void {
    this.waiting.delete(job.id);
    job.use(build(job.recipe));
    this.settle();
  }

  private settle(): void {
    for (const idler of this.idlers.splice(0)) {
      if (this.pending(idler.all)) this.idlers.push(idler);
      else idler.done();
    }
    if (this.waiting.size || !this.done) return;
    const done = this.done;
    this.done = undefined;
    done();
  }

  private queue: (() => void)[] = [];
  /** One thing per idle slice, so a frame is never asked for two. */
  private idle(run: () => void): void {
    this.queue.push(run);
    if (this.queue.length > 1) return;
    const slice = () => {
      this.queue[0]!();
      this.queue.shift();
      if (this.queue.length) schedule();
    };
    // The timeout keeps it moving while the menu animation leaves no idle time.
    const schedule = () => ('requestIdleCallback' in window ? requestIdleCallback(slice, { timeout: 80 }) : setTimeout(slice, 30));
    schedule();
  }
}
