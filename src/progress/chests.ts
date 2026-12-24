/** Two chests per world: nine stars open the first, fifteen the second. They wait for ever. */
import { SKIN_PRICE, TRAIL_PRICE, type SkinId, type TrailId } from '../store/catalog';
import type { Profile } from '../store/data';

export const WORLDS = [1, 2, 3, 4] as const;
export const LEVELS_PER_WORLD = 6;
export const CHEST_STARS = [9, 15] as const;
export const CHEST_IDS = ['1a', '1b', '2a', '2b', '3a', '3b', '4a', '4b'] as const;
export type ChestId = (typeof CHEST_IDS)[number];

export interface Prize { pearls: number; skin?: SkinId; trail?: TrailId }

const PRIZES: Record<ChestId, Prize> = {
  '1a': { pearls: 80 }, '1b': { pearls: 120, skin: 'pirate' },
  '2a': { pearls: 100 }, '2b': { pearls: 150, trail: 'rainbow' },
  '3a': { pearls: 120 }, '3b': { pearls: 180, skin: 'astronaut' },
  '4a': { pearls: 150 }, '4b': { pearls: 220, trail: 'neon' },
};

export const chestWorld = (id: ChestId): number => Number(id[0]);
export const chestNeed = (id: ChestId): number => CHEST_STARS[id[1] === 'a' ? 0 : 1];

export function worldStars(p: Profile, world: number): number {
  let n = 0;
  for (let i = 1; i <= LEVELS_PER_WORLD; i++) n += p.stars[String((world - 1) * LEVELS_PER_WORLD + i)] ?? 0;
  return n;
}

export type ChestState = 'locked' | 'ready' | 'open';
export const chestState = (p: Profile, id: ChestId): ChestState =>
  p.chests.includes(id) ? 'open' : worldStars(p, chestWorld(id)) >= chestNeed(id) ? 'ready' : 'locked';

/** What opening it would give this player: something already owned turns into its price in pearls. */
export function chestPrize(p: Profile, id: ChestId): Prize {
  const { pearls, skin, trail } = PRIZES[id];
  if (skin) return p.skins.includes(skin) ? { pearls: pearls + SKIN_PRICE[skin] } : { pearls, skin };
  if (trail) return p.trails.includes(trail) ? { pearls: pearls + TRAIL_PRICE[trail] } : { pearls, trail };
  return { pearls };
}
