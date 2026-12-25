/** What the endless river leaves in a profile: its record, the run to take up again and the prize at the end. */
import type { Level } from '../sim/types';
import type { Game } from '../sim/state';
import type { Profile } from '../store/data';
import type { RiverRun } from '../store/river';
import type { Medal } from './badges';
import { award } from './book';
import type { RunStats } from './tracker';

export const FEATHERS_PER_STRETCH = 15;

/** The river opens once the plug is out. */
export const riverOpen = (p: Profile, levels: readonly Level[]): boolean => beatenBosses(p, levels).some((l) => l.boss === 'plug');
export const beatenBosses = (p: Profile, levels: readonly Level[]): Level[] => levels.filter((l) => l.boss && p.stars[String(l.id)]);

export interface RiverEnd {
  safe: number;
  stretches: number;
  pearls: number;
  feathers: number;
  record: boolean;
}

/** At every lock: the run is kept, and what is safe counts for the record from that moment. */
export function keepRiver(p: Profile, run: RiverRun): void {
  p.river.run = run;
  if (run.safe > p.river.best.safe) p.river.best = { safe: run.safe, stretches: run.stretch };
}

/**
 * What a stretch played counts for in the badges: what happens in the water. A stretch is no win, so
 * nothing that counts wins moves, and neither does the count that picks the next course.
 */
export function noteStretch(p: Profile, run: RunStats, levels: readonly Level[]): Medal[] {
  const s = p.stats, add = (a: number, b: number): number => Math.min(1e9, a + b);
  s.ducks = Math.max(s.ducks, run.ducks);
  s.chain = Math.max(s.chain, run.chain);
  s.surf = Math.max(s.surf, run.surf);
  s.unbeatable = Math.max(s.unbeatable, Math.floor(run.unbeatable));
  s.kills = add(s.kills, run.kills);
  s.pearls = add(s.pearls, run.pearls);
  return award(p, levels);
}

/**
 * The run is over, lost in `g` or arrived at the end: the pearls picked up, the lost stretch's included,
 * and feathers for the stretches beaten. The ducks themselves pay nothing, or the start would be worth
 * swimming over and over.
 */
export function endRiver(p: Profile, run: RiverRun, g?: Game): RiverEnd {
  const pearls = run.pearls + (g ? Math.round(g.pearlCount * g.mods.pearls) : 0);
  const feathers = run.stretch * FEATHERS_PER_STRETCH;
  keepRiver(p, run);
  p.river.run = null;
  p.pearls += pearls;
  p.feathers += feathers;
  return { safe: run.safe, stretches: run.stretch, pearls, feathers, record: run.safe > run.mark };
}
