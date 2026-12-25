/**
 * What the endless river keeps in a profile (design §4.3): the best run and the one left half way. It is
 * read like everything else in a save, trusting nothing.
 */
import { isTacticBits } from '../sim/tactics';
import type { Difficulty, RoleId, UpgradeId } from '../sim/types';

/** What a golden door in a lock can give, and how many times it can give it. */
export const DOORS = ['rate', 'range', 'damage', 'pierce', 'fireman', 'umbrella', 'whistle'] as const satisfies readonly (UpgradeId | RoleId)[];
export type Door = (typeof DOORS)[number];
export const DOOR_MAX: Record<Door, number> = { rate: 5, range: 4, damage: 3, pierce: 3, fireman: 2, umbrella: 3, whistle: 3 };

/** Far past where any run ends. */
export const RIVER_MOST_STRETCHES = 999;
const MOST_SAFE = 999_999, MOST_PEARLS = 999_999;

export interface RiverRun {
  seed: number;
  /** Stretches beaten: the next one to swim is this plus one. */
  stretch: number;
  /** Ducks brought to the bank, which nothing takes away. */
  safe: number;
  picks: Door[];
  /** A lock has been reached and its door not chosen yet. */
  choosing: boolean;
  /** The Avalanche as it was at the last lock. */
  charge: number;
  pearls: number;
  difficulty: Difficulty;
  /** As `tacticBits` packs them. */
  tactics: number;
  /** The record when the river was begun: what has to be passed. */
  mark: number;
}

export interface River {
  best: { safe: number; stretches: number };
  run: RiverRun | null;
}

export const noRiver = (): River => ({ best: { safe: 0, stretches: 0 }, run: null });

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const whole = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max;

/** A run is kept only if every part of it could have happened: a doubtful one is better forgotten. */
function cleanRun(v: unknown): RiverRun | null {
  if (!isObject(v)) return null;
  const { seed, stretch, safe, picks, choosing, charge, pearls, difficulty, tactics, mark } = v;
  if (!whole(seed, 0xffffffff) || !whole(stretch, RIVER_MOST_STRETCHES) || !whole(safe, MOST_SAFE)) return null;
  if (!whole(charge, MOST_SAFE) || !whole(pearls, MOST_PEARLS) || !isTacticBits(tactics) || !whole(mark, MOST_SAFE)) return null;
  if (difficulty !== 'splash' && difficulty !== 'normal' && difficulty !== 'storm') return null;
  if (!Array.isArray(picks) || picks.length > stretch || typeof choosing !== 'boolean') return null;
  const list = picks.filter((p): p is Door => DOORS.includes(p as Door));
  if (list.length !== picks.length || DOORS.some((p) => list.filter((q) => q === p).length > DOOR_MAX[p])) return null;
  return { seed, stretch, safe, picks: list, choosing, charge, pearls, difficulty, tactics, mark };
}

export function cleanRiver(v: unknown): River {
  const o = isObject(v) ? v : {}, best = isObject(o.best) ? o.best : {};
  return {
    best: whole(best.safe, MOST_SAFE) && whole(best.stretches, RIVER_MOST_STRETCHES) ? { safe: best.safe, stretches: best.stretches } : { safe: 0, stretches: 0 },
    run: cleanRun(o.run),
  };
}
