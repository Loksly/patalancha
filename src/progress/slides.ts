/**
 * When the slide comes out: once Don Tapón gives way, then after every other boss and at the last tile of
 * each rank. What is due is read off the profile, so a slide left half way is still owed, and one ride
 * settles everything due at that moment, so an old save is not handed a queue of them.
 */
import type { Profile } from '../store/data';
import type { Level } from '../sim/types';
import { LAST_RANK, place, TILES_PER_RANK } from './ranks';

export function slidesDue(p: Profile, levels: readonly Level[]): string[] {
  const beaten = levels.filter((l) => l.boss && p.stars[String(l.id)]);
  // Nothing drains before the plug is out.
  if (!beaten.some((l) => l.boss === 'plug')) return [];
  const tile = place(p.feathers).index;
  const ends = Array.from({ length: LAST_RANK }, (_, r) => r).filter((r) => tile >= r * TILES_PER_RANK + TILES_PER_RANK - 1);
  return [...beaten.map((l) => `boss${l.id}`), ...ends.map((r) => `rank${r}`)].filter((id) => !p.slid.includes(id));
}
