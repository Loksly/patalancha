/**
 * Work done before it is shown. It never fails whoever waits for it: should it break, or take too long
 * with somebody waiting, they go on and do on the spot what was left.
 */

/** Seconds a player is left waiting for it, at most. */
export const PATIENCE = 5;

interface Job { done: Promise<void>; hurry: () => void }

export class Ahead {
  private readonly jobs = new Map<string, Job>();
  private made?: string;

  /** Whether the last thing made was this. */
  is(key: string): boolean { return this.made === key; }

  /** `work` asks `urgent` whether to go straight on instead of leaving frames between its pieces. */
  make(key: string, work: (urgent: () => boolean) => Promise<void>): Promise<void> {
    if (this.made === key) return Promise.resolve();
    let job = this.jobs.get(key);
    if (job) return job.done;
    let urgent = false, giveUp!: () => void, timer: ReturnType<typeof setTimeout> | undefined;
    const limit = new Promise<void>((done) => { giveUp = done; });
    const run = (async () => work(() => urgent))().catch((error: unknown) => console.warn(error));
    job = {
      done: Promise.race([run, limit]).then(() => {
        clearTimeout(timer);
        this.made = key;
        this.jobs.delete(key);
      }),
      hurry: () => {
        urgent = true;
        timer ??= setTimeout(giveUp, PATIENCE * 1000);
      },
    };
    this.jobs.set(key, job);
    return job.done;
  }

  /** Somebody is waiting, for whatever is being made. */
  hurry(): void { for (const job of this.jobs.values()) job.hurry(); }
}
