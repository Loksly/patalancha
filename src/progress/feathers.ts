/** What feathers are paid for. Every win pays, so the path never stops. */
import type { RunKind } from './next';

export const FEATHERS = { win: 20, star: 10, lostLate: 5, path: 25, boss: 100, slide: [10, 30] } as const;
export const BADGE_FEATHERS = [40, 80, 150] as const;

export interface Deed {
  kind?: RunKind;
  /** Share of the rings caught on a slide, 0 to 1. */
  rings?: number;
  won: boolean;
  stars: number;
  /** A level of the list that had already been beaten. */
  again: boolean;
  /** Lost after swimming past the middle. */
  pastHalf: boolean;
}

/** Feathers for the run itself; new paths, bosses and badges are paid on top. */
export function runFeathers(d: Deed): number {
  // A slide cannot be lost: it pays by its rings alone.
  if (d.kind === 'slide') {
    const [least, most] = FEATHERS.slide;
    return Math.round(least + (most - least) * Math.max(0, Math.min(1, d.rings ?? 0)));
  }
  if (!d.won) return d.pastHalf ? FEATHERS.lostLate : 0;
  const full = FEATHERS.win + FEATHERS.star * Math.max(0, Math.min(3, d.stars));
  return d.again ? Math.floor(full / 2) : full;
}
