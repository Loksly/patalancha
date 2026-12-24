/**
 * Watches a run the way the sound does: it reads the state and the events after each step and never
 * touches them. Ducks are counted through the flock's total, whatever bodies it is made of.
 */
import { Cause, Ev } from '../sim/events';
import type { Game } from '../sim/state';
import { DT } from '../sim/constants';

export interface RunStats {
  /** Biggest flock. */
  ducks: number;
  /** Longest chain of bath bombs. */
  chain: number;
  /** Most Grime swept by one avalanche. */
  surf: number;
  kills: number;
  /** Longest stretch, in seconds, with the combo at its top. */
  unbeatable: number;
  /** One bit per formation used. */
  formations: number;
  pearls: number;
  /** Ducks lost along the way, and left at the end. */
  lost: number;
  left: number;
}

export const emptyRun = (): RunStats => ({ ducks: 0, chain: 0, surf: 0, kills: 0, unbeatable: 0, formations: 0, pearls: 0, lost: 0, left: 0 });

const TOP_COMBO = 4.999;

export class RunTracker {
  readonly run = emptyRun();
  private swept = 0;
  private held = 0;

  /** After every step, while its events are still there. */
  watch(g: Game): void {
    const r = this.run, f = g.flock;
    for (let i = 0; i < g.events.length; i++) {
      const e = g.events.list[i]!;
      if (e.type === Ev.Avalanche) this.swept = 0;
      else if (e.type === Ev.Kill && e.b === Cause.Avalanche) r.surf = Math.max(r.surf, ++this.swept);
    }
    r.ducks = Math.max(r.ducks, f.n);
    r.chain = Math.max(r.chain, g.chain);
    r.formations |= 1 << f.formation;
    this.held = g.combo >= TOP_COMBO ? this.held + DT : 0;
    r.unbeatable = Math.max(r.unbeatable, this.held);
    r.kills = g.kills;
    r.pearls = g.pearlCount;
    r.lost = f.lost;
    r.left = f.n;
  }
}
