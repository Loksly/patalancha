/**
 * Courses of the later worlds. Their seeds live far above the classic ones, a million to each world,
 * so that nothing published moves. What builds one comes with its world's part: until then a course is
 * only a name, and `unbuilt` says so.
 */
import type { Level } from '../../sim/types';
import { APPROVED_POOL } from '../pool/approved';
import type { Entry } from './approved';

export const EXTRA_FROM = 1_000_000, EXTRA_SPAN = 1_000_000;

export interface Extra {
  world: 3;
  /** A seed picks its theme from these by its remainder: the list is frozen once a seed of it is published. */
  themes: readonly string[];
  /** Approved seeds, rank by rank. */
  approved: readonly (readonly Entry[])[];
  build?: (rank: number, seed: number, stars?: readonly [number, number]) => Level;
}

/** In the order of their ranges. A new world goes at the end. */
export const EXTRAS: Extra[] = [
  { world: 3, themes: ['doors', 'eddies', 'tube', 'whistle'], approved: APPROVED_POOL },
];

export const extraOf = (seed: number): Extra | undefined => (seed >= EXTRA_FROM ? EXTRAS[Math.floor((seed - EXTRA_FROM) / EXTRA_SPAN)] : undefined);
