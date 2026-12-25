/**
 * What does not come with the first download. Everything is asked for in a quiet moment after booting
 * and, in any case, before it is needed; the service worker keeps it all from the first visit.
 */
import { LEVELS } from '../levels';
import type { Level } from '../sim/types';
import { createLoader } from './loader';

export interface Parts {
  menus: typeof import('./menus');
  slide: typeof import('./slide');
  world1: typeof import('./world1');
  world2: typeof import('./world2');
  world3: typeof import('./world3');
  world4: typeof import('./world4');
  river: typeof import('./river');
}
export type PartName = keyof Parts;
export type World = 1 | 2 | 3 | 4;

export const parts = createLoader<Parts>({
  menus: () => import('./menus'),
  slide: () => import('./slide'),
  world1: () => import('./world1'),
  world2: () => import('./world2'),
  world3: () => import('./world3'),
  world4: () => import('./world4'),
  river: () => import('./river'),
});

export const WORLD_PARTS: Readonly<Record<World, `world${World}`>> = { 1: 'world1', 2: 'world2', 3: 'world3', 4: 'world4' };

/** The world whose part a level cannot be played without, if any. */
export const worldNeeded = (level: Level): World | undefined => (level.world !== 1 ? level.world : level.boss ? 1 : undefined);

/**
 * What is fetched ahead of need, in the order it is likely to be wanted: a world only once it has a level
 * in the list. Development jumps to levels that are not, and loads EVERY_PART.
 */
export const ALL_PARTS: readonly PartName[] = ['menus', 'slide', ...new Set(LEVELS.flatMap((l) => { const world = worldNeeded(l); return world ? [WORLD_PARTS[world]] : []; })), 'river'];
export const EVERY_PART: readonly PartName[] = ['menus', 'slide', ...Object.values(WORLD_PARTS), 'river'];
