/**
 * Badges a run has already reached while it is still being played, for the small notice. Only those whose
 * count cannot go back: how a run ends is not known yet. Nothing is written; the result books them.
 */
import type { Profile } from '../store/data';
import type { Level } from '../sim/types';
import { badgeValue, tierFor, type BadgeId, type Medal } from './badges';
import type { RunStats } from './tracker';

const SO_FAR: Partial<Record<BadgeId, (held: number, run: RunStats) => number>> = {
  patosaur: (held, r) => Math.max(held, r.ducks),
  domino: (held, r) => Math.max(held, r.chain),
  surfer: (held, r) => Math.max(held, r.surf),
  unstoppable: (held, r) => Math.max(held, Math.floor(r.unbeatable)),
  broom: (held, r) => held + r.kills,
  pearler: (held, r) => held + r.pearls,
};

export function liveMedals(p: Profile, run: RunStats, levels: readonly Level[]): Medal[] {
  const medals: Medal[] = [];
  for (const [id, of] of Object.entries(SO_FAR) as [BadgeId, (held: number, run: RunStats) => number][]) {
    const tier = tierFor(id, of(badgeValue(id, p, levels), run), levels);
    if (tier > (p.badges[id] ?? 0)) medals.push({ id, tier: tier as Medal['tier'] });
  }
  return medals;
}
