/**
 * What does not come with the first download. Everything is asked for in a quiet moment after booting
 * and, in any case, before it is needed; the service worker keeps it all from the first visit.
 */
import type { Level } from '../sim/types';
import { createLoader } from './loader';

export interface Parts {
  menus: typeof import('./menus');
  slide: typeof import('./slide');
  world1: typeof import('./world1');
  world2: typeof import('./world2');
  world3: typeof import('./world3');
}
export type PartName = keyof Parts;
export type World = 1 | 2 | 3;

export const parts = createLoader<Parts>({
  menus: () => import('./menus'),
  slide: () => import('./slide'),
  world1: () => import('./world1'),
  world2: () => import('./world2'),
  world3: () => import('./world3'),
});

/** In the order they are likely to be wanted. */
export const ALL_PARTS: readonly PartName[] = ['menus', 'slide', 'world1', 'world2', 'world3'];
export const WORLD_PARTS: Readonly<Record<World, 'world1' | 'world2' | 'world3'>> = { 1: 'world1', 2: 'world2', 3: 'world3' };

/** The world whose part a level cannot be played without, if any. */
export const worldNeeded = (level: Level): World | undefined => (level.world === 2 || level.world === 3 ? level.world : level.boss ? 1 : undefined);
